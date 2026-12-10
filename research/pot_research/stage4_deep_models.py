"""Stage 4 Deep Learning Models for Google Colab GPU Ablation vs Stage 3 LightGBM:
  - Method #13: Shallow Typed-Edge Recipe Graph Neural Network (ShallowRecipeGNN)
  - Method #14: Cross-Asset Shared-Weight Small LSTM (SharedWeightSmallLSTM)
  - Method #15: PatchTST (Patched Time-Series Transformer) with Explicit Recipe-Graph Fusion

All 3 models share:
  1. Strictly causal <= B_{t-1} sequence & graph features (zero lookahead).
  2. Dual-head Pinball Quantile Loss predicting (q50, q10) on the exact same B_{t+1} 3-branch ROI label as Method #12.
  3. Exact apples-to-apples trading replay via `simulate_predicted_quantiles_on_s1b` under #16/#17/#18/#19 & #22.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

import numpy as np

from pot_research.gold_fees import GoldFeeSchedule
from pot_research.ml_ranker import LeagueRecipeDataset, simulate_ml_guided_s1b
from pot_research.recipes import ResolvedRecipe
from pot_research.simulator import LeagueMarketPanel
from pot_research.stage1_engine import Stage1RunSummary


@dataclass
class Stage4DeepDataset:
    league: str
    slug: str
    X_tab: np.ndarray  # [N, F=30] tabular + 1-hop graph features from Stage 3
    X_seq: np.ndarray  # [N, L, C=6] causal trailing hourly sequences per candidate
    X_graph_nbr: np.ndarray  # [N, 3, F_node=8] typed neighbor summary (upstream, downstream, same-family)
    y_roi: np.ndarray  # [N] realized B_{t+1} 3-branch ROI
    t_idx: np.ndarray  # [N]
    recipe_idx: np.ndarray  # [N]
    meta_rows: list[dict[str, Any]]


def build_stage4_deep_dataset(
    panel: LeagueMarketPanel,
    recipes: list[ResolvedRecipe],
    base_ds: LeagueRecipeDataset,
    *,
    seq_len: int = 168,
) -> Stage4DeepDataset:
    """Attach strictly causal trailing hourly sequences [N, seq_len, 6] & typed recipe-graph neighbor tensors [N, 3, 8].

    Sequence channels (all strictly <= obs = t - 1, scale-invariant):
      0: recipe gross spread (clipped [-0.95, 2.5])
      1: input 1h log return
      2: output 1h log return
      3: input log1p(vol_ex) centered by trailing mean
      4: output log1p(vol_ex) centered by trailing mean
      5: spread delta vs 24h mean
    """
    n_t = len(panel.hours)
    n_r = len(recipes)

    indexed_map: dict[int, tuple[ResolvedRecipe, int, int]] = {}
    for r_i, rec in enumerate(recipes):
        in_i = panel.asset_index.get(rec.input_asset_id)
        out_i = panel.asset_index.get(rec.output_asset_id)
        if in_i is not None and out_i is not None:
            indexed_map[r_i] = (rec, in_i, out_i)

    # Typed recipe graph adjacency: upstream recipe, downstream recipe, same-family peers
    by_output = {rec.output_asset_id: r_i for r_i, (rec, _, _) in indexed_map.items()}
    by_input = {rec.input_asset_id: r_i for r_i, (rec, _, _) in indexed_map.items()}
    fam_members: dict[str, list[int]] = {}
    for r_i, (rec, _, _) in indexed_map.items():
        fam_members.setdefault(rec.family, []).append(r_i)

    with np.errstate(divide="ignore", invalid="ignore"):
        log_p = np.where(panel.prices > 0, np.log(panel.prices), np.nan)
        log_v = np.where(np.isfinite(panel.vol_ex) & (panel.vol_ex > 0), np.log1p(panel.vol_ex), 0.0)
        ret_1h = np.zeros_like(log_p)
        ret_1h[1:] = np.where(np.isfinite(log_p[1:]) & np.isfinite(log_p[:-1]), np.clip(log_p[1:] - log_p[:-1], -0.5, 0.5), 0.0)

    spread_mat = np.zeros((n_t, n_r), dtype=np.float32)
    for r_i, (rec, in_i, out_i) in indexed_map.items():
        p_in = panel.prices[:, in_i]
        p_out = panel.prices[:, out_i]
        with np.errstate(divide="ignore", invalid="ignore"):
            s = (p_out * rec.output_qty - p_in * rec.input_qty) / (p_in * rec.input_qty)
        spread_mat[:, r_i] = np.where(np.isfinite(s), np.clip(s, -0.95, 2.5), 0.0).astype(np.float32)

    n_samples = base_ds.X.shape[0]
    X_seq = np.zeros((n_samples, seq_len, 6), dtype=np.float32)
    X_nbr = np.zeros((n_samples, 3, 8), dtype=np.float32)

    def node_vec(obs_i: int, r_idx: int) -> np.ndarray:
        if r_idx not in indexed_map:
            return np.zeros(8, dtype=np.float32)
        _, in_i, out_i = indexed_map[r_idx]
        s_now = float(spread_mat[obs_i, r_idx])
        s_prev6 = float(spread_mat[max(0, obs_i - 6), r_idx])
        return np.array(
            [
                s_now,
                s_now - s_prev6,
                float(ret_1h[obs_i, in_i]),
                float(ret_1h[obs_i, out_i]),
                float(log_v[obs_i, in_i]) / 12.0,
                float(log_v[obs_i, out_i]) / 12.0,
                float(panel.hourly_vol[obs_i, in_i]),
                float(panel.hourly_vol[obs_i, out_i]),
            ],
            dtype=np.float32,
        )

    for k in range(n_samples):
        t = int(base_ds.t_idx[k])
        r_i = int(base_ds.recipe_idx[k])
        obs = t - 1
        rec, in_i, out_i = indexed_map[r_i]

        start = max(0, obs - seq_len + 1)
        win_len = obs - start + 1
        offset = seq_len - win_len

        sp_w = spread_mat[start : obs + 1, r_i]
        lv_in_w = log_v[start : obs + 1, in_i]
        lv_out_w = log_v[start : obs + 1, out_i]
        sp_mean = float(np.mean(sp_w[-24:])) if win_len > 0 else 0.0

        X_seq[k, offset:, 0] = sp_w
        X_seq[k, offset:, 1] = ret_1h[start : obs + 1, in_i]
        X_seq[k, offset:, 2] = ret_1h[start : obs + 1, out_i]
        X_seq[k, offset:, 3] = (lv_in_w - float(np.mean(lv_in_w))) / 3.0
        X_seq[k, offset:, 4] = (lv_out_w - float(np.mean(lv_out_w))) / 3.0
        X_seq[k, offset:, 5] = sp_w - sp_mean

        # Edge type 0: upstream recipe producing my input
        up_r = by_output.get(rec.input_asset_id)
        if up_r is not None:
            X_nbr[k, 0] = node_vec(obs, up_r)
        # Edge type 1: downstream recipe consuming my output
        dn_r = by_input.get(rec.output_asset_id)
        if dn_r is not None:
            X_nbr[k, 1] = node_vec(obs, dn_r)
        # Edge type 2: mean of same-family peer recipes
        peers = [p for p in fam_members.get(rec.family, []) if p != r_i]
        if peers:
            X_nbr[k, 2] = np.mean([node_vec(obs, p) for p in peers], axis=0)

    return Stage4DeepDataset(
        league=base_ds.league,
        slug=base_ds.slug,
        X_tab=base_ds.X.astype(np.float32),
        X_seq=X_seq,
        X_graph_nbr=X_nbr,
        y_roi=base_ds.y_roi.astype(np.float32),
        t_idx=base_ds.t_idx,
        recipe_idx=base_ds.recipe_idx,
        meta_rows=base_ds.meta_rows,
    )


class _PrecomputedQuantileAdapter:
    """Thin adapter letting Stage 4 neural models reuse Stage 3's exact `simulate_ml_guided_s1b` engine."""

    def __init__(self, pred_q50: np.ndarray, pred_q10: np.ndarray) -> None:
        self._p50 = np.asarray(pred_q50, dtype=np.float64)
        self._p10 = np.asarray(pred_q10, dtype=np.float64)

    def predict(self, _X: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        return self._p50, self._p10


def simulate_predicted_quantiles_on_s1b(
    panel: LeagueMarketPanel,
    recipes: list[ResolvedRecipe],
    base_ds: LeagueRecipeDataset,
    pred_q50_all: np.ndarray,
    pred_q10_all: np.ndarray,
    fee_schedule: GoldFeeSchedule,
    risk_cfg: dict[str, Any],
    *,
    variant: str,
    gold_scenario: str,
    initial_capital_ex: float = 1000.0,
    initial_gold: float = 150_000.0,
    hourly_gold_income: float = 50_000.0 / 24.0,
    q10_tail_weight: float = 0.40,
    min_pred_q50: float = 0.03,
    min_pred_q10: float = -0.06,
    delay_hours: int = 1,
    anomaly_mask: np.ndarray | None = None,
) -> Stage1RunSummary:
    """Delegate directly to Stage 3 `simulate_ml_guided_s1b` for bit-for-bit identical trading physics."""
    adapter: Any = _PrecomputedQuantileAdapter(pred_q50_all, pred_q10_all)
    return simulate_ml_guided_s1b(
        panel,
        recipes,
        base_ds,
        adapter,
        fee_schedule,
        risk_cfg,
        variant=variant,
        gold_scenario=gold_scenario,
        initial_capital_ex=initial_capital_ex,
        initial_gold=initial_gold,
        hourly_gold_income=hourly_gold_income,
        q10_tail_weight=q10_tail_weight,
        min_pred_q50=min_pred_q50,
        min_pred_q10=min_pred_q10,
        delay_hours=delay_hours,
        anomaly_mask=anomaly_mask,
    )


def train_and_predict_stage4_torch(
    model_kind: str,
    train_datasets: list[Stage4DeepDataset],
    test_dataset: Stage4DeepDataset,
    *,
    epochs: int = 12,
    batch_size: int = 256,
    lr: float = 1e-3,
    seed: int = 42,
) -> tuple[np.ndarray, np.ndarray, dict[str, Any]]:
    """Train Method #13 (GNN), #14 (Shared LSTM), or #15 (PatchTST) on GPU/CPU with Dual Pinball Loss."""
    try:
        import torch
        import torch.nn as nn
        from torch.utils.data import DataLoader, TensorDataset
    except ImportError as exc:
        raise RuntimeError(
            "PyTorch is required to train Stage 4 deep models. Run inside Google Colab GPU via "
            "research/notebooks/04_stage4_gpu_deep_models_ablation.ipynb or install torch."
        ) from exc

    torch.manual_seed(seed)
    np.random.seed(seed)
    device = torch.device("cuda" if torch.cuda.is_available() else ("mps" if torch.backends.mps.is_available() else "cpu"))

    X_tab_tr = np.vstack([d.X_tab for d in train_datasets])
    X_seq_tr = np.vstack([d.X_seq for d in train_datasets])
    X_nbr_tr = np.vstack([d.X_graph_nbr for d in train_datasets])
    y_tr = np.concatenate([d.y_roi for d in train_datasets])

    # Strictly causal standardization fitted ONLY on train folds
    tab_mu = np.mean(X_tab_tr, axis=0, keepdims=True)
    tab_sd = np.maximum(np.std(X_tab_tr, axis=0, keepdims=True), 1e-4)
    X_tab_tr_n = np.clip((X_tab_tr - tab_mu) / tab_sd, -8.0, 8.0)
    X_tab_te_n = np.clip((test_dataset.X_tab - tab_mu) / tab_sd, -8.0, 8.0)

    class ShallowRecipeGNN(nn.Module):
        """Method #13: 2-layer typed-edge message passing over (upstream, downstream, family) neighbors + self features."""

        def __init__(self, f_tab: int, f_nbr: int = 8, hidden: int = 64) -> None:
            super().__init__()
            self.self_enc = nn.Sequential(nn.Linear(f_tab, hidden), nn.GELU(), nn.LayerNorm(hidden))
            self.edge_msgs = nn.ModuleList([nn.Sequential(nn.Linear(f_nbr, hidden), nn.GELU()) for _ in range(3)])
            self.gate = nn.Sequential(nn.Linear(hidden * 2, hidden), nn.Sigmoid())
            self.head = nn.Sequential(nn.Linear(hidden, hidden // 2), nn.GELU(), nn.Dropout(0.15), nn.Linear(hidden // 2, 2))

        def forward(self, tab: Any, _seq: Any, nbr: Any) -> Any:
            h_self = self.self_enc(tab)
            msg = sum(self.edge_msgs[i](nbr[:, i, :]) for i in range(3)) / 3.0
            g = self.gate(torch.cat([h_self, msg], dim=-1))
            h = h_self + g * msg
            return self.head(h)

    class SharedWeightSmallLSTM(nn.Module):
        """Method #14: Cross-asset shared-weight lightweight 2-layer LSTM over trailing 48h + tabular fusion."""

        def __init__(self, f_tab: int, c_seq: int = 6, hidden: int = 64) -> None:
            super().__init__()
            self.lstm = nn.LSTM(c_seq, hidden, num_layers=2, batch_first=True, dropout=0.15)
            self.tab_proj = nn.Sequential(nn.Linear(f_tab, 32), nn.GELU())
            self.head = nn.Sequential(nn.Linear(hidden + 32, 48), nn.GELU(), nn.Dropout(0.15), nn.Linear(48, 2))

        def forward(self, tab: Any, seq: Any, _nbr: Any) -> Any:
            # Use trailing 48h window for compact hourly sequence dynamics
            out, _ = self.lstm(seq[:, -48:, :])
            h_seq = out[:, -1, :]
            h_tab = self.tab_proj(tab)
            return self.head(torch.cat([h_seq, h_tab], dim=-1))

    class PatchTSTWithRecipeFusion(nn.Module):
        """Method #15: PatchTST over 168h (7d) series (patch=12h, stride=6h) + explicit recipe-graph fusion."""

        def __init__(self, f_tab: int, c_seq: int = 6, patch_len: int = 12, stride: int = 6, d_model: int = 64) -> None:
            super().__init__()
            self.patch_len = patch_len
            self.stride = stride
            self.patch_proj = nn.Linear(patch_len * c_seq, d_model)
            enc_layer = nn.TransformerEncoderLayer(
                d_model=d_model, nhead=4, dim_feedforward=128, dropout=0.15, batch_first=True, activation="gelu"
            )
            self.encoder = nn.TransformerEncoder(enc_layer, num_layers=2)
            self.tab_proj = nn.Sequential(nn.Linear(f_tab + 24, 48), nn.GELU(), nn.LayerNorm(48))
            self.head = nn.Sequential(nn.Linear(d_model + 48, 48), nn.GELU(), nn.Dropout(0.15), nn.Linear(48, 2))

        def forward(self, tab: Any, seq: Any, nbr: Any) -> Any:
            # Unfold [B, L, C] -> [B, N_patches, patch_len * C]
            patches = seq.unfold(dimension=1, size=self.patch_len, step=self.stride)
            b, n_p, c, p_l = patches.shape
            tokens = self.patch_proj(patches.reshape(b, n_p, c * p_l))
            z = self.encoder(tokens).mean(dim=1)
            graph_flat = nbr.reshape(b, -1)
            g = self.tab_proj(torch.cat([tab, graph_flat], dim=-1))
            return self.head(torch.cat([z, g], dim=-1))

    f_tab = X_tab_tr_n.shape[1]
    if model_kind == "gnn_13":
        net: Any = ShallowRecipeGNN(f_tab).to(device)
    elif model_kind == "lstm_14":
        net = SharedWeightSmallLSTM(f_tab).to(device)
    elif model_kind == "patchtst_15":
        net = PatchTSTWithRecipeFusion(f_tab).to(device)
    else:
        raise ValueError(f"Unknown Stage 4 model_kind: {model_kind}")

    def pinball_loss(preds: Any, target: Any) -> Any:
        e50 = target - preds[:, 0]
        e10 = target - preds[:, 1]
        l50 = torch.maximum(0.50 * e50, (0.50 - 1.0) * e50).mean()
        l10 = torch.maximum(0.10 * e10, (0.10 - 1.0) * e10).mean()
        return l50 + l10

    ds_tr = TensorDataset(
        torch.from_numpy(X_tab_tr_n),
        torch.from_numpy(X_seq_tr),
        torch.from_numpy(X_nbr_tr),
        torch.from_numpy(y_tr),
    )
    loader = DataLoader(ds_tr, batch_size=batch_size, shuffle=True)
    opt = torch.optim.AdamW(net.parameters(), lr=lr, weight_decay=1e-4)

    net.train()
    for _ in range(epochs):
        for b_tab, b_seq, b_nbr, b_y in loader:
            b_tab, b_seq, b_nbr, b_y = b_tab.to(device), b_seq.to(device), b_nbr.to(device), b_y.to(device)
            opt.zero_grad()
            out = net(b_tab, b_seq, b_nbr)
            loss = pinball_loss(out, b_y)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(net.parameters(), 1.0)
            opt.step()

    net.eval()
    preds_list = []
    with torch.no_grad():
        for i in range(0, test_dataset.X_tab.shape[0], batch_size):
            b_tab = torch.from_numpy(X_tab_te_n[i : i + batch_size]).to(device)
            b_seq = torch.from_numpy(test_dataset.X_seq[i : i + batch_size]).to(device)
            b_nbr = torch.from_numpy(test_dataset.X_graph_nbr[i : i + batch_size]).to(device)
            preds_list.append(net(b_tab, b_seq, b_nbr).cpu().numpy())

    preds_all = np.vstack(preds_list) if preds_list else np.zeros((0, 2), dtype=np.float32)
    p50 = preds_all[:, 0]
    p10 = np.minimum(preds_all[:, 1], p50)

    y_te = test_dataset.y_roi
    mae = float(np.mean(np.abs(y_te - p50))) if y_te.size > 0 else 0.0
    corr = float(np.corrcoef(y_te, p50)[0, 1]) if (y_te.size > 5 and np.std(p50) > 1e-9) else 0.0
    tail_rate = float(np.mean(y_te < p10)) if y_te.size > 0 else 0.0
    q80 = float(np.percentile(p50, 80)) if p50.size > 0 else 0.0
    q20 = float(np.percentile(p50, 20)) if p50.size > 0 else 0.0

    metrics = {
        "device": str(device),
        "n_train": int(y_tr.size),
        "n_test": int(y_te.size),
        "oos_mae_q50": round(mae, 4),
        "oos_corr_q50": round(corr, 4),
        "oos_q10_empirical_tail_rate": round(tail_rate, 4),
        "oos_top20pct_mean_roi": round(float(np.mean(y_te[p50 >= q80])), 4) if y_te.size > 0 else 0.0,
        "oos_bot20pct_mean_roi": round(float(np.mean(y_te[p50 <= q20])), 4) if y_te.size > 0 else 0.0,
    }
    return p50, p10, metrics
