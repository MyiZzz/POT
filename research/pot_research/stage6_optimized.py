"""Stage 6 Comprehensive Optimization Suite (strictly causal <= B_{t-1}, zero test-set leakage):
  1. Upgraded 35-feature causal representation (+5 persistence, liquidity-stability, macro & gold-payback features).
  2. Regularized 3-seed bagged LightGBM v2 with chronological inner-validation (last 15% of train seasons) early stopping.
  3. Upgraded GPU Deep Models (#14 Residual LayerNorm LSTM v2 + #15 RevIN PatchTST v2):
     - Structural non-crossing quantile head: q10 = q50 - softplus(delta_raw)
     - 25 epochs, AdamW + CosineAnnealingLR, chronological inner-val best-checkpoint restore, 3-seed ensemble.
  4. Chronological Inner-Validation Conformal q10 Calibration (aligns empirical tail risk tightly to 10%).
  5. Unified Champion Execution Engine: Tri-Model Ensemble (0.40 LGBM + 0.35 LSTM + 0.25 PatchTST) +
     Method #20 CVaR-95% MILP (gamma=0.5) + Method #24 Rule #6 (14d 99th-pct jump stress cap & EOS taper).
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import lightgbm as lgb
import numpy as np

from pot_research.day_ahead import evaluate_day_ahead_models_on_panel
from pot_research.gold_fees import GoldFeeSchedule
from pot_research.ml_ranker import FEATURE_NAMES as BASE_30_FEATURES
from pot_research.ml_ranker import LeagueRecipeDataset
from pot_research.recipes import ResolvedRecipe
from pot_research.risk_guard import compute_hourly_tod_mad_anomalies
from pot_research.simulator import LeagueMarketPanel, _liquidity_branch_cfg, _slippage_frac
from pot_research.stage1_engine import (
    Stage1RunSummary,
    _expected_recipe_batch_obs,
    choose_optimal_settlement,
)
from pot_research.stage4_deep_models import Stage4DeepDataset, build_stage4_deep_dataset
from pot_research.stage5_capstone import (
    CVaRMilpCandidate,
    _scenario_pnls_for_candidate,
    solve_cvar95_milp_portfolio,
)

EXTRA_5_FEATURES = [
    "spread_ewma_ratio_12h",
    "spread_positive_streak_24h",
    "vol_stability_24h",
    "basket_ret_24h",
    "recipe_gold_to_profit_ratio",
]

STAGE6_FEATURE_NAMES = [*BASE_30_FEATURES, *EXTRA_5_FEATURES]


def build_stage6_recipe_dataset(
    panel: LeagueMarketPanel,
    recipes: list[ResolvedRecipe],
    fee_schedule: GoldFeeSchedule,
    risk_cfg: dict[str, Any],
    *,
    anomaly_mask: np.ndarray | None = None,
    pred_log_vol: np.ndarray | None = None,
    delay_hours: int = 1,
) -> LeagueRecipeDataset:
    """Build 35-feature strictly causal (<= B_{t-1}) dataset with persistence, stability & gold-payback features."""
    n_t = len(panel.hours)
    if anomaly_mask is None:
        anomaly_mask, _ = compute_hourly_tod_mad_anomalies(panel.prices, panel.vol_ex, panel.hours)
    if pred_log_vol is None:
        unique_aids = sorted({r.input_asset_id for r in recipes} | {r.output_asset_id for r in recipes})
        _, pred_log_vol = evaluate_day_ahead_models_on_panel(panel, unique_aids)

    indexed: list[tuple[int, ResolvedRecipe, int, int]] = []
    for r_i, rec in enumerate(recipes):
        in_i = panel.asset_index.get(rec.input_asset_id)
        out_i = panel.asset_index.get(rec.output_asset_id)
        if in_i is not None and out_i is not None:
            indexed.append((r_i, rec, in_i, out_i))

    by_output: dict[str, int] = {rec.output_asset_id: r_i for r_i, rec, _, _ in indexed}
    by_input: dict[str, int] = {rec.input_asset_id: r_i for r_i, rec, _, _ in indexed}
    upstream_of = {r_i: by_output[rec.input_asset_id] for r_i, rec, _, _ in indexed if rec.input_asset_id in by_output}
    downstream_of = {r_i: by_input[rec.output_asset_id] for r_i, rec, _, _ in indexed if rec.output_asset_id in by_input}

    n_r = len(recipes)
    spread_mat = np.full((n_t, n_r), np.nan, dtype=np.float64)
    for r_i, rec, in_i, out_i in indexed:
        p_in = panel.prices[:, in_i]
        p_out = panel.prices[:, out_i]
        with np.errstate(divide="ignore", invalid="ignore"):
            s = (p_out * rec.output_qty - p_in * rec.input_qty) / (p_in * rec.input_qty)
        spread_mat[:, r_i] = np.where(np.isfinite(s) & (s > -0.95) & (s < 5.0), s, np.nan)

    with np.errstate(divide="ignore", invalid="ignore"):
        log_p = np.where(panel.prices > 0, np.log(panel.prices), np.nan)
        log_v = np.where(np.isfinite(panel.vol_ex) & (panel.vol_ex > 0), np.log1p(panel.vol_ex), 0.0)
        log_b = np.where(panel.basket_index > 0, np.log(panel.basket_index), 0.0)

    X_rows: list[list[float]] = []
    y_rows: list[float] = []
    t_rows: list[int] = []
    r_rows: list[int] = []
    meta_rows: list[dict[str, Any]] = []

    ewma_weights_12 = np.exp(-np.arange(12)[::-1] / 4.0)
    ewma_weights_12 /= np.sum(ewma_weights_12)

    for t in range(25, n_t - delay_hours):
        obs = t - 1
        exec_idx = t + delay_hours

        fam_spreads: dict[str, list[float]] = {}
        for r_i, rec, _, _ in indexed:
            sv = spread_mat[obs, r_i]
            if math.isfinite(sv):
                fam_spreads.setdefault(rec.family, []).append(float(sv))
        fam_med = {f: float(np.median(vals)) for f, vals in fam_spreads.items()}

        dt_obs = panel.hours[obs]
        hod = getattr(dt_obs, "hour", obs % 24)
        dow = dt_obs.weekday() if hasattr(dt_obs, "weekday") else (obs // 24) % 7
        days_since = obs / 24.0
        phase_num = 0.0 if days_since < 7.0 else (1.0 if days_since < 35.0 else 2.0)
        basket_ret_24h = float(np.clip(log_b[obs] - log_b[obs - 24], -1.0, 1.0))

        for r_i, rec, in_i, out_i in indexed:
            obs_s = spread_mat[obs, r_i]
            if not math.isfinite(obs_s) or obs_s <= 0.01 or obs_s > 2.5:
                continue
            p_in_obs = panel.prices[obs, in_i]
            p_out_obs = panel.prices[obs, out_i]
            v_in_obs = float(panel.vol_ex[obs, in_i]) if math.isfinite(panel.vol_ex[obs, in_i]) else 0.0
            v_out_obs = float(panel.vol_ex[obs, out_i]) if math.isfinite(panel.vol_ex[obs, out_i]) else 0.0
            if min(v_in_obs, v_out_obs) < 50.0:
                continue

            # Label strictly at B_{t+delay_hours}
            p_in_e = panel.prices[exec_idx, in_i]
            p_out_e = panel.prices[exec_idx, out_i]
            if not (math.isfinite(p_in_e) and math.isfinite(p_out_e) and p_in_e > 0 and p_out_e > 0):
                continue

            v_in_e = float(panel.vol_ex[exec_idx, in_i]) if math.isfinite(panel.vol_ex[exec_idx, in_i]) else 0.0
            v_out_e = float(panel.vol_ex[exec_idx, out_i]) if math.isfinite(panel.vol_ex[exec_idx, out_i]) else 0.0
            in_not_e = float(p_in_e) * rec.input_qty
            out_not_e = float(p_out_e) * rec.output_qty
            s_in_e = _slippage_frac(risk_cfg, float(panel.hourly_vol[exec_idx, in_i]), in_not_e, v_in_e)
            s_out_e = _slippage_frac(risk_cfg, float(panel.hourly_vol[exec_idx, out_i]), out_not_e, v_out_e)
            buy_c_e = in_not_e * (1.0 + s_in_e)
            sell_r_e = out_not_e * (1.0 - s_out_e)
            _, bcfg_e = _liquidity_branch_cfg(risk_cfg, min(v_in_e, v_out_e) if (v_in_e > 0 and v_out_e > 0) else max(v_in_e, v_out_e))
            w_f = float(bcfg_e["full_fill_prob"])
            w_p = float(bcfg_e["partial_fill_prob"])
            pr = float(bcfg_e["partial_fill_ratio"])
            exo = float(bcfg_e["orphan_unwind_extra_slippage_bps"]) / 10_000.0
            oq = max(1, int(math.floor(rec.input_qty * pr))) if rec.input_qty > 1 else 0
            part_pnl = oq * float(p_in_e) * (max(0.1, 1.0 - s_in_e - exo) - (1.0 + s_in_e))
            exp_pnl_e = w_f * (sell_r_e - buy_c_e) + w_p * part_pnl
            realized_roi = float(np.clip(exp_pnl_e / max(buy_c_e, 1e-9), -0.80, 1.50))

            s_win24 = spread_mat[obs - 23 : obs + 1, r_i]
            s_fin = s_win24[np.isfinite(s_win24)]
            if s_fin.size >= 4:
                s_std = max(float(np.std(s_fin)), 0.01)
                s_z24 = float(np.clip((obs_s - float(np.mean(s_fin))) / s_std, -6.0, 6.0))
            else:
                s_z24 = 0.0
            s_6 = spread_mat[obs - 6, r_i]
            s_chg6 = float(obs_s - s_6) if math.isfinite(s_6) else 0.0

            def safe_ret(a_i: int, lag: int) -> float:
                a, b = log_p[obs, a_i], log_p[obs - lag, a_i]
                return float(np.clip(a - b, -1.5, 1.5)) if (math.isfinite(a) and math.isfinite(b)) else 0.0

            lv_in = float(log_v[obs, in_i])
            lv_out = float(log_v[obs, out_i])
            p_lv_in = pred_log_vol[t, in_i]
            p_lv_out = pred_log_vol[t, out_i]
            da_ratio_in = float(np.clip(p_lv_in - lv_in, -3.0, 3.0)) if math.isfinite(p_lv_in) else 0.0
            da_ratio_out = float(np.clip(p_lv_out - lv_out, -3.0, 3.0)) if math.isfinite(p_lv_out) else 0.0

            unit_in_ex = float(p_in_obs) * rec.input_qty
            unit_out_ex = float(p_out_obs) * rec.output_qty
            buy_g = fee_schedule.leg_gold_cost(
                pay_asset_id="exalted", pay_qty=unit_in_ex, pay_category="currency", pay_price_ex=1.0,
                receive_asset_id=rec.input_asset_id, receive_qty=rec.input_qty,
                receive_category=rec.input_category, receive_price_ex=float(p_in_obs),
            )
            _, _, sell_g_opt = choose_optimal_settlement(panel, obs, unit_out_ex, fee_schedule)
            up_s = spread_mat[obs, upstream_of[r_i]] if r_i in upstream_of else np.nan
            dn_s = spread_mat[obs, downstream_of[r_i]] if r_i in downstream_of else np.nan

            # 5 new strictly causal features
            s_win12 = np.where(np.isfinite(spread_mat[obs - 11 : obs + 1, r_i]), spread_mat[obs - 11 : obs + 1, r_i], obs_s)
            ewma12 = float(np.dot(s_win12, ewma_weights_12))
            spread_ewma_ratio = float(np.clip((obs_s + 0.05) / max(ewma12 + 0.05, 0.02), 0.1, 5.0))
            pos_streak_24h = float(np.mean(s_fin > 0.05)) if s_fin.size > 0 else 0.0

            v_min_24 = np.minimum(
                np.where(np.isfinite(panel.vol_ex[obs - 23 : obs + 1, in_i]), panel.vol_ex[obs - 23 : obs + 1, in_i], 0.0),
                np.where(np.isfinite(panel.vol_ex[obs - 23 : obs + 1, out_i]), panel.vol_ex[obs - 23 : obs + 1, out_i], 0.0),
            )
            med_v24 = max(float(np.median(v_min_24)), 50.0)
            vol_stab_24h = float(np.clip(min(v_in_obs, v_out_obs) / med_v24, 0.05, 5.0))

            obs_gross_profit = max(unit_out_ex - unit_in_ex, 1.0)
            gold_to_profit = float(np.clip(math.log1p((buy_g + sell_g_opt) / obs_gross_profit), 0.0, 12.0))

            feat = [
                float(obs_s), s_z24, s_chg6,
                safe_ret(in_i, 6), safe_ret(in_i, 24), safe_ret(out_i, 6), safe_ret(out_i, 24),
                lv_in, lv_out, lv_in - lv_out,
                float(panel.hourly_vol[obs, in_i]), float(panel.hourly_vol[obs, out_i]),
                da_ratio_in, da_ratio_out,
                buy_g / max(unit_in_ex, 1e-6), sell_g_opt / max(unit_out_ex, 1e-6),
                math.log1p(rec.input_qty), days_since, phase_num,
                math.sin(2.0 * math.pi * hod / 24.0), math.cos(2.0 * math.pi * hod / 24.0),
                math.sin(2.0 * math.pi * dow / 7.0), math.cos(2.0 * math.pi * dow / 7.0),
                1.0 if anomaly_mask[obs, in_i] else 0.0, 1.0 if anomaly_mask[obs, out_i] else 0.0,
                float(up_s) if math.isfinite(up_s) else 0.0, float(dn_s) if math.isfinite(dn_s) else 0.0,
                float(fam_med.get(rec.family, obs_s)),
                1.0 if rec.family == "delirium_emotion_3to1" else 0.0,
                1.0 if rec.family == "splinter_combine" else 0.0,
                # New Stage 6 features (indices 30..34)
                spread_ewma_ratio,
                pos_streak_24h,
                vol_stab_24h,
                basket_ret_24h,
                gold_to_profit,
            ]
            X_rows.append(feat)
            y_rows.append(realized_roi)
            t_rows.append(t)
            r_rows.append(r_i)
            meta_rows.append({"t": t, "r_i": r_i})

    X = np.array(X_rows, dtype=np.float64) if X_rows else np.zeros((0, len(STAGE6_FEATURE_NAMES)), dtype=np.float64)
    return LeagueRecipeDataset(
        league=panel.league,
        slug=panel.slug,
        X=X,
        y_roi=np.array(y_rows, dtype=np.float64),
        t_idx=np.array(t_rows, dtype=np.int64),
        recipe_idx=np.array(r_rows, dtype=np.int64),
        meta_rows=meta_rows,
    )


def _chronological_inner_split(train_datasets: list[LeagueRecipeDataset], val_frac: float = 0.15) -> tuple[np.ndarray, np.ndarray]:
    """Return boolean masks (is_tr, is_val) taking the chronological tail `val_frac` of each train league."""
    tr_masks = []
    val_masks = []
    for ds in train_datasets:
        n = ds.X.shape[0]
        cut = max(1, int(math.floor(n * (1.0 - val_frac))))
        m_tr = np.zeros(n, dtype=bool)
        m_val = np.zeros(n, dtype=bool)
        m_tr[:cut] = True
        m_val[cut:] = True
        tr_masks.append(m_tr)
        val_masks.append(m_val)
    return np.concatenate(tr_masks), np.concatenate(val_masks)


def conformal_q10_shift(y_val: np.ndarray, val_q10: np.ndarray, target_alpha: float = 0.10) -> float:
    """Compute finite-sample conformal shift delta such that P(y_val < val_q10 + delta) ≈ target_alpha."""
    if y_val.size < 30:
        return 0.0
    # Residual r = y - q10; we want target_alpha quantile of r to equal 0 -> shift = quantile(y - q10, target_alpha)
    shift = float(np.quantile(y_val - val_q10, target_alpha))
    return float(np.clip(shift, -0.08, 0.08))


@dataclass
class Stage6LgbmBaggedBundle:
    models_q50: list[lgb.Booster]
    models_q10: list[lgb.Booster]
    conformal_shift_q10: float
    feature_names: list[str]
    train_leagues: list[str]
    test_league: str
    oos_metrics: dict[str, Any]

    def predict(self, X: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        p50 = np.mean([m.predict(X) for m in self.models_q50], axis=0)
        p10 = np.mean([m.predict(X) for m in self.models_q10], axis=0) + self.conformal_shift_q10
        return p50, np.minimum(p10, p50)


def train_stage6_lgbm_v2(
    train_datasets: list[LeagueRecipeDataset],
    test_dataset: LeagueRecipeDataset,
    *,
    seeds: tuple[int, ...] = (42, 137, 2026),
    max_rounds: int = 360,
) -> tuple[Stage6LgbmBaggedBundle, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Train regularized 3-seed bagged LightGBM v2 with strict chronological inner-val early stopping + conformal q10."""
    X_all = np.vstack([d.X for d in train_datasets])
    y_all = np.concatenate([d.y_roi for d in train_datasets])
    is_tr, is_val = _chronological_inner_split(train_datasets, val_frac=0.15)
    X_tr, y_tr = X_all[is_tr], y_all[is_tr]
    X_va, y_va = X_all[is_val], y_all[is_val]

    models_q50: list[lgb.Booster] = []
    models_q10: list[lgb.Booster] = []
    val_p50_list: list[np.ndarray] = []
    val_p10_list: list[np.ndarray] = []

    for seed in seeds:
        base_params = {
            "learning_rate": 0.03,
            "num_leaves": 31,
            "max_depth": 6,
            "min_child_samples": 60,
            "subsample": 0.8,
            "subsample_freq": 1,
            "colsample_bytree": 0.78,
            "reg_alpha": 1.0,
            "reg_lambda": 5.0,
            "verbose": -1,
            "seed": seed,
            "n_jobs": 4,
        }
        dtr = lgb.Dataset(X_tr, label=y_tr, feature_name=STAGE6_FEATURE_NAMES, free_raw_data=False)
        dva = lgb.Dataset(X_va, label=y_va, reference=dtr, free_raw_data=False)
        m50 = lgb.train(
            {**base_params, "objective": "quantile", "alpha": 0.50, "metric": "quantile"},
            dtr,
            num_boost_round=max_rounds,
            valid_sets=[dva],
            callbacks=[lgb.early_stopping(35, verbose=False)],
        )
        m10 = lgb.train(
            {**base_params, "objective": "quantile", "alpha": 0.10, "metric": "quantile"},
            dtr,
            num_boost_round=max_rounds,
            valid_sets=[dva],
            callbacks=[lgb.early_stopping(35, verbose=False)],
        )
        models_q50.append(m50)
        models_q10.append(m10)
        val_p50_list.append(m50.predict(X_va))
        val_p10_list.append(m10.predict(X_va))

    val_p50 = np.mean(val_p50_list, axis=0)
    val_p10_raw = np.mean(val_p10_list, axis=0)
    shift_q10 = conformal_q10_shift(y_va, val_p10_raw, target_alpha=0.10)

    bundle = Stage6LgbmBaggedBundle(
        models_q50=models_q50,
        models_q10=models_q10,
        conformal_shift_q10=shift_q10,
        feature_names=STAGE6_FEATURE_NAMES,
        train_leagues=[d.league for d in train_datasets],
        test_league=test_dataset.league,
        oos_metrics={},
    )
    te_p50, te_p10 = bundle.predict(test_dataset.X)
    bundle.oos_metrics = _compute_oos_metrics(test_dataset.y_roi, te_p50, te_p10, y_all.size, shift_q10)
    return bundle, te_p50, te_p10, val_p50, np.minimum(val_p10_raw + shift_q10, val_p50)


def _compute_oos_metrics(
    y_te: np.ndarray,
    p50: np.ndarray,
    p10: np.ndarray,
    n_train: int,
    conformal_shift: float,
    device: str = "cpu",
) -> dict[str, Any]:
    mae = float(np.mean(np.abs(y_te - p50))) if y_te.size > 0 else 0.0
    corr = float(np.corrcoef(y_te, p50)[0, 1]) if (y_te.size > 5 and np.std(p50) > 1e-9) else 0.0
    tail = float(np.mean(y_te < p10)) if y_te.size > 0 else 0.0
    q80 = float(np.percentile(p50, 80)) if p50.size > 0 else 0.0
    q20 = float(np.percentile(p50, 20)) if p50.size > 0 else 0.0
    return {
        "device": device,
        "n_train": int(n_train),
        "n_test": int(y_te.size),
        "conformal_shift_q10": round(conformal_shift, 4),
        "oos_mae_q50": round(mae, 4),
        "oos_corr_q50": round(corr, 4),
        "oos_q10_empirical_tail_rate": round(tail, 4),
        "oos_top20pct_mean_roi": round(float(np.mean(y_te[p50 >= q80])), 4) if y_te.size > 0 else 0.0,
        "oos_bot20pct_mean_roi": round(float(np.mean(y_te[p50 <= q20])), 4) if y_te.size > 0 else 0.0,
    }


def train_stage6_deep_v2_torch(
    model_kind: str,  # "lstm_v2" | "patchtst_v2"
    train_datasets: list[Stage4DeepDataset],
    test_dataset: Stage4DeepDataset,
    *,
    seeds: tuple[int, ...] = (42, 137, 2026),
    epochs: int = 24,
    batch_size: int = 256,
    lr: float = 1.2e-3,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, dict[str, Any]]:
    """Train upgraded Stage 6 GPU deep models (Residual LSTM v2 / RevIN PatchTST v2) with:
      - Chronological inner-val (last 15% of train seasons) best-checkpoint restore (zero test leakage)
      - Structural non-crossing quantile head: q10 = q50 - softplus(delta)
      - AdamW + CosineAnnealingLR + 3-seed ensembling + Conformal q10 calibration.
    """
    try:
        import torch
        import torch.nn as nn
        import torch.nn.functional as F
        from torch.utils.data import DataLoader, TensorDataset
    except ImportError as exc:
        raise RuntimeError("PyTorch required — run Stage 6 GPU notebook on Google Colab Tesla T4.") from exc

    device = torch.device("cuda" if torch.cuda.is_available() else ("mps" if torch.backends.mps.is_available() else "cpu"))

    X_tab_all = np.vstack([d.X_tab for d in train_datasets])
    X_seq_all = np.vstack([d.X_seq for d in train_datasets])
    X_nbr_all = np.vstack([d.X_graph_nbr for d in train_datasets])
    y_all = np.concatenate([d.y_roi for d in train_datasets])

    # Strictly chronological inner validation split from train seasons
    tr_m_list, va_m_list = [], []
    for d in train_datasets:
        n = d.X_tab.shape[0]
        cut = max(1, int(math.floor(n * 0.85)))
        m_tr = np.zeros(n, dtype=bool)
        m_va = np.zeros(n, dtype=bool)
        m_tr[:cut] = True
        m_va[cut:] = True
        tr_m_list.append(m_tr)
        va_m_list.append(m_va)
    is_tr = np.concatenate(tr_m_list)
    is_va = np.concatenate(va_m_list)

    # Fit standardization strictly on inner training subset
    tab_mu = np.mean(X_tab_all[is_tr], axis=0, keepdims=True)
    tab_sd = np.maximum(np.std(X_tab_all[is_tr], axis=0, keepdims=True), 1e-4)
    X_tab_tr_n = np.clip((X_tab_all[is_tr] - tab_mu) / tab_sd, -8.0, 8.0).astype(np.float32)
    X_tab_va_n = np.clip((X_tab_all[is_va] - tab_mu) / tab_sd, -8.0, 8.0).astype(np.float32)
    X_tab_te_n = np.clip((test_dataset.X_tab - tab_mu) / tab_sd, -8.0, 8.0).astype(np.float32)

    X_seq_tr, X_seq_va = X_seq_all[is_tr], X_seq_all[is_va]
    X_nbr_tr, X_nbr_va = X_nbr_all[is_tr], X_nbr_all[is_va]
    y_tr, y_va = y_all[is_tr], y_all[is_va]

    class ResidualSharedLSTMv2(nn.Module):
        """Upgraded Method #14: LayerNorm + 2-layer LSTM (48h) + Residual Tabular/Graph Gated Fusion + Non-Crossing Quantiles."""

        def __init__(self, f_tab: int, c_seq: int = 6, hidden: int = 80) -> None:
            super().__init__()
            self.seq_in = nn.LayerNorm(c_seq)
            self.lstm = nn.LSTM(c_seq, hidden, num_layers=2, batch_first=True, dropout=0.20)
            self.seq_norm = nn.LayerNorm(hidden * 2)
            self.tab_enc = nn.Sequential(
                nn.Linear(f_tab + 24, 64), nn.GELU(), nn.LayerNorm(64), nn.Dropout(0.15), nn.Linear(64, 64), nn.GELU()
            )
            self.fusion = nn.Sequential(
                nn.Linear(hidden * 2 + 64, 64), nn.GELU(), nn.LayerNorm(64), nn.Dropout(0.15)
            )
            self.head_q50 = nn.Linear(64, 1)
            self.head_gap = nn.Linear(64, 1)

        def forward(self, tab: Any, seq: Any, nbr: Any) -> Any:
            s = self.seq_in(seq[:, -48:, :])
            out, _ = self.lstm(s)
            # Concatenate last hidden state + mean-pooled temporal summary
            h_seq = self.seq_norm(torch.cat([out[:, -1, :], out.mean(dim=1)], dim=-1))
            h_tab = self.tab_enc(torch.cat([tab, nbr.reshape(tab.shape[0], -1)], dim=-1))
            h = self.fusion(torch.cat([h_seq, h_tab], dim=-1)) + h_tab
            q50 = self.head_q50(h).squeeze(-1)
            q10 = q50 - F.softplus(self.head_gap(h).squeeze(-1))
            return torch.stack([q50, q10], dim=-1)

    class RevINPatchTSTv2(nn.Module):
        """Upgraded Method #15: Reversible Instance Norm (RevIN) PatchTST (168h, patch=12h, stride=6h) + Graph Fusion."""

        def __init__(self, f_tab: int, c_seq: int = 6, patch_len: int = 12, stride: int = 6, d_model: int = 64) -> None:
            super().__init__()
            self.patch_len = patch_len
            self.stride = stride
            self.patch_proj = nn.Linear(patch_len * c_seq, d_model)
            self.pos_emb = nn.Parameter(torch.randn(1, 32, d_model) * 0.02)
            enc_layer = nn.TransformerEncoderLayer(
                d_model=d_model, nhead=4, dim_feedforward=128, dropout=0.20, batch_first=True, activation="gelu", norm_first=True
            )
            self.encoder = nn.TransformerEncoder(enc_layer, num_layers=2)
            self.tab_enc = nn.Sequential(
                nn.Linear(f_tab + 24, 64), nn.GELU(), nn.LayerNorm(64), nn.Dropout(0.15)
            )
            self.fusion = nn.Sequential(nn.Linear(d_model + 64, 64), nn.GELU(), nn.LayerNorm(64), nn.Dropout(0.15))
            self.head_q50 = nn.Linear(64, 1)
            self.head_gap = nn.Linear(64, 1)

        def forward(self, tab: Any, seq: Any, nbr: Any) -> Any:
            # Per-instance causal channel normalization (RevIN) to stabilize across league macro shifts
            mu = seq.mean(dim=1, keepdim=True)
            sd = torch.sqrt(seq.var(dim=1, keepdim=True, unbiased=False) + 1e-4)
            seq_n = torch.clamp((seq - mu) / sd, -6.0, 6.0)
            patches = seq_n.unfold(dimension=1, size=self.patch_len, step=self.stride)
            b, n_p, c, p_l = patches.shape
            tokens = self.patch_proj(patches.reshape(b, n_p, c * p_l)) + self.pos_emb[:, :n_p, :]
            z = self.encoder(tokens).mean(dim=1)
            h_tab = self.tab_enc(torch.cat([tab, nbr.reshape(b, -1)], dim=-1))
            h = self.fusion(torch.cat([z, h_tab], dim=-1)) + h_tab
            q50 = self.head_q50(h).squeeze(-1)
            q10 = q50 - F.softplus(self.head_gap(h).squeeze(-1))
            return torch.stack([q50, q10], dim=-1)

    def pinball_loss(preds: Any, target: Any) -> Any:
        e50 = target - preds[:, 0]
        e10 = target - preds[:, 1]
        l50 = torch.maximum(0.50 * e50, -0.50 * e50).mean()
        l10 = torch.maximum(0.10 * e10, -0.90 * e10).mean()
        return l50 + l10

    def predict_batched(net: Any, tab_np: np.ndarray, seq_np: np.ndarray, nbr_np: np.ndarray) -> np.ndarray:
        net.eval()
        out_l = []
        with torch.no_grad():
            for i in range(0, tab_np.shape[0], batch_size * 2):
                bt = torch.from_numpy(tab_np[i : i + batch_size * 2]).to(device)
                bs = torch.from_numpy(seq_np[i : i + batch_size * 2]).to(device)
                bn = torch.from_numpy(nbr_np[i : i + batch_size * 2]).to(device)
                out_l.append(net(bt, bs, bn).cpu().numpy())
        return np.vstack(out_l) if out_l else np.zeros((0, 2), dtype=np.float32)

    val_preds_seeds = []
    te_preds_seeds = []
    f_tab = X_tab_tr_n.shape[1]

    for seed in seeds:
        torch.manual_seed(seed)
        np.random.seed(seed)
        net: Any = (
            ResidualSharedLSTMv2(f_tab).to(device)
            if model_kind == "lstm_v2"
            else RevINPatchTSTv2(f_tab).to(device)
        )
        ds_tr = TensorDataset(
            torch.from_numpy(X_tab_tr_n),
            torch.from_numpy(X_seq_tr),
            torch.from_numpy(X_nbr_tr),
            torch.from_numpy(y_tr),
        )
        loader = DataLoader(ds_tr, batch_size=batch_size, shuffle=True)
        opt = torch.optim.AdamW(net.parameters(), lr=lr, weight_decay=3e-4)
        sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=epochs, eta_min=1e-4)

        best_val_loss = float("inf")
        best_state = None
        y_va_t = torch.from_numpy(y_va).to(device)

        for _ in range(epochs):
            net.train()
            for bt, bs, bn, by in loader:
                bt, bs, bn, by = bt.to(device), bs.to(device), bn.to(device), by.to(device)
                opt.zero_grad()
                loss = pinball_loss(net(bt, bs, bn), by)
                loss.backward()
                torch.nn.utils.clip_grad_norm_(net.parameters(), 1.0)
                opt.step()
            sched.step()

            # Evaluate strictly on chronological inner validation slice
            vp = predict_batched(net, X_tab_va_n, X_seq_va, X_nbr_va)
            with torch.no_grad():
                v_loss = float(pinball_loss(torch.from_numpy(vp).to(device), y_va_t).item())
            if v_loss < best_val_loss:
                best_val_loss = v_loss
                best_state = {k: v.detach().cpu().clone() for k, v in net.state_dict().items()}

        if best_state is not None:
            net.load_state_dict(best_state)
        val_preds_seeds.append(predict_batched(net, X_tab_va_n, X_seq_va, X_nbr_va))
        te_preds_seeds.append(predict_batched(net, X_tab_te_n, test_dataset.X_seq, test_dataset.X_graph_nbr))

    val_ens = np.mean(val_preds_seeds, axis=0)
    te_ens = np.mean(te_preds_seeds, axis=0)
    shift_q10 = conformal_q10_shift(y_va, val_ens[:, 1], target_alpha=0.10)

    te_p50 = te_ens[:, 0]
    te_p10 = np.minimum(te_ens[:, 1] + shift_q10, te_p50)
    va_p50 = val_ens[:, 0]
    va_p10 = np.minimum(val_ens[:, 1] + shift_q10, va_p50)
    metrics = _compute_oos_metrics(test_dataset.y_roi, te_p50, te_p10, y_all.size, shift_q10, device=str(device))
    return te_p50, te_p10, va_p50, va_p10, metrics


def simulate_unified_cvar_stress_champion(
    panel: LeagueMarketPanel,
    recipes: list[ResolvedRecipe],
    ds: LeagueRecipeDataset,
    pred_q50_all: np.ndarray,
    pred_q10_all: np.ndarray,
    fee_schedule: GoldFeeSchedule,
    risk_cfg: dict[str, Any],
    *,
    variant: str,
    gamma_cvar: float = 0.5,
    enable_rule24_stress_eos: bool = True,
    gold_scenario: str = "mapping_50k_per_day",
    initial_capital_ex: float = 1000.0,
    initial_gold: float = 150_000.0,
    hourly_gold_income: float = 50_000.0 / 24.0,
    min_pred_q50: float = 0.03,
    min_pred_q10: float = -0.06,
    delay_hours: int = 1,
    anomaly_mask: np.ndarray | None = None,
) -> Stage1RunSummary:
    """Unified Champion Engine: Predicted (q50, q10) + Method #20 CVaR-95% MILP + Method #24 Stress Cap & EOS Taper."""
    pred_lookup: dict[tuple[int, int], tuple[float, float]] = {}
    for k in range(ds.X.shape[0]):
        pred_lookup[(int(ds.t_idx[k]), int(ds.recipe_idx[k]))] = (float(pred_q50_all[k]), float(pred_q10_all[k]))

    n_t = len(panel.hours)
    init_basket = initial_capital_ex / float(panel.basket_index[0])
    reserve_basket = init_basket
    gold_balance = initial_gold
    total_gold_spent = 0.0
    trades = 0
    wins = 0
    trade_rois: list[float] = []
    eq_curve: list[float] = [init_basket]
    max_part = float(risk_cfg["slippage_model"].get("max_hourly_volume_participation", 0.15))

    with np.errstate(divide="ignore", invalid="ignore"):
        log_p = np.where(panel.prices > 0, np.log(panel.prices), np.nan)
        ret_1h = np.zeros_like(log_p)
        ret_1h[1:] = np.where(np.isfinite(log_p[1:]) & np.isfinite(log_p[:-1]), log_p[1:] - log_p[:-1], 0.0)

    indexed = [
        (r_i, r, panel.asset_index[r.input_asset_id], panel.asset_index[r.output_asset_id])
        for r_i, r in enumerate(recipes)
        if r.input_asset_id in panel.asset_index and r.output_asset_id in panel.asset_index
    ]

    for t in range(25, n_t - delay_hours):
        obs = t - 1
        exec_idx = t + delay_hours
        gold_balance += hourly_gold_income
        liquid_ex = reserve_basket * float(panel.basket_index[obs])
        free_gold = max(0.0, gold_balance - max(5_000.0, 0.05 * gold_balance) - 10_000.0)
        days_since = obs / 24.0

        eos_cap_mult = 1.0
        eos_min_q50 = min_pred_q50
        if enable_rule24_stress_eos:
            if days_since >= 75.0:
                eos_cap_mult = 0.50
                eos_min_q50 = max(min_pred_q50, 0.05)
            elif days_since >= 55.0:
                eos_cap_mult = 0.75
                eos_min_q50 = max(min_pred_q50, 0.04)

        milp_cands: list[CVaRMilpCandidate] = []
        for r_i, rec, in_i, out_i in indexed:
            if anomaly_mask is not None and (anomaly_mask[obs, in_i] or anomaly_mask[obs, out_i]):
                continue
            pred = pred_lookup.get((t, r_i))
            if pred is None:
                continue
            p50, p10 = pred
            if p50 < eos_min_q50 or p10 < min_pred_q10:
                continue

            p_in = panel.prices[obs, in_i]
            p_out = panel.prices[obs, out_i]
            v_in = float(panel.vol_ex[obs, in_i]) if math.isfinite(panel.vol_ex[obs, in_i]) else 0.0
            v_out = float(panel.vol_ex[obs, out_i]) if math.isfinite(panel.vol_ex[obs, out_i]) else 0.0
            if not (math.isfinite(p_in) and math.isfinite(p_out) and p_in > 0 and p_out > 0) or min(v_in, v_out) < 50.0:
                continue

            est = _expected_recipe_batch_obs(
                panel, obs, rec, in_i, out_i, fee_schedule, risk_cfg,
                subpath="no_inv_craft", use_optimal_settlement=True,
            )
            if est is None:
                continue
            _, cap_req, _, worst_gold, settle_id = est

            max_b_vol = max(1, min(6, int(math.floor((min(v_in, v_out) * max_part) / max(float(p_in) * rec.input_qty, 1e-6)))))
            max_b = max_b_vol
            if enable_rule24_stress_eos and obs >= 48:
                w0 = max(1, obs - 336)
                in_up_99 = float(np.percentile(np.maximum(0.0, ret_1h[w0 : obs + 1, in_i]), 99))
                out_dn_99 = float(np.percentile(np.maximum(0.0, -ret_1h[w0 : obs + 1, out_i]), 99))
                worst_jump_frac = min(0.80, max(0.08, in_up_99 + out_dn_99))
                stress_cap_ex = (liquid_ex * 0.025) / worst_jump_frac
                max_b = min(max_b, max(1, int(math.floor(stress_cap_ex / max(cap_req, 1e-6)))))

            _, bcfg = _liquidity_branch_cfg(risk_cfg, min(v_in, v_out))
            scen = _scenario_pnls_for_candidate(
                p50, p10, cap_req, float(bcfg["full_fill_prob"]), float(bcfg["partial_fill_prob"]),
                0.04 + float(bcfg["orphan_unwind_extra_slippage_bps"]) / 10_000.0,
            )
            milp_cands.append(
                CVaRMilpCandidate(
                    recipe_id=rec.id,
                    capital_per_batch_ex=cap_req,
                    worst_gold_per_batch=worst_gold,
                    expected_profit_per_batch_ex=cap_req * p50,
                    scenario_pnls_per_batch=scen,
                    max_batches=max_b,
                    payload=(rec, in_i, out_i, settle_id),
                )
            )

        if not milp_cands:
            eq_curve.append(reserve_basket)
            continue

        chosen, _ = solve_cvar95_milp_portfolio(
            milp_cands,
            available_capital_ex=liquid_ex * 0.25 * eos_cap_mult,
            free_gold=free_gold,
            gamma_cvar=gamma_cvar,
            alpha=0.95,
            max_total_batches=8,
        )

        for cand, batches in chosen:
            rec, in_i, out_i, _ = cand.payload
            p_in_e = panel.prices[exec_idx, in_i]
            p_out_e = panel.prices[exec_idx, out_i]
            if not (math.isfinite(p_in_e) and math.isfinite(p_out_e) and p_in_e > 0 and p_out_e > 0):
                continue
            v_in_e = float(panel.vol_ex[exec_idx, in_i]) if math.isfinite(panel.vol_ex[exec_idx, in_i]) else 0.0
            v_out_e = float(panel.vol_ex[exec_idx, out_i]) if math.isfinite(panel.vol_ex[exec_idx, out_i]) else 0.0
            in_not_e = float(p_in_e) * rec.input_qty * batches
            out_not_e = float(p_out_e) * rec.output_qty * batches
            s_in_e = _slippage_frac(risk_cfg, float(panel.hourly_vol[exec_idx, in_i]), in_not_e, v_in_e)
            s_out_e = _slippage_frac(risk_cfg, float(panel.hourly_vol[exec_idx, out_i]), out_not_e, v_out_e)
            buy_c = in_not_e * (1.0 + s_in_e)
            sell_r = out_not_e * (1.0 - s_out_e)

            buy_g = fee_schedule.leg_gold_cost(
                pay_asset_id="exalted", pay_qty=buy_c, pay_category="currency", pay_price_ex=1.0,
                receive_asset_id=rec.input_asset_id, receive_qty=rec.input_qty * batches,
                receive_category=rec.input_category, receive_price_ex=float(p_in_e),
            )
            _, _, sell_g = choose_optimal_settlement(panel, exec_idx, sell_r, fee_schedule)
            tot_g = buy_g + sell_g
            if gold_balance < tot_g:
                continue

            _, bcfg_e = _liquidity_branch_cfg(risk_cfg, min(v_in_e, v_out_e) if (v_in_e > 0 and v_out_e > 0) else max(v_in_e, v_out_e))
            w_f = float(bcfg_e["full_fill_prob"])
            w_p = float(bcfg_e["partial_fill_prob"])
            pr = float(bcfg_e["partial_fill_ratio"])
            exo = float(bcfg_e["orphan_unwind_extra_slippage_bps"]) / 10_000.0
            oq = max(1, int(math.floor(rec.input_qty * batches * pr))) if rec.input_qty * batches > 1 else 0
            part_pnl = oq * float(p_in_e) * (max(0.1, 1.0 - s_in_e - exo) - (1.0 + s_in_e))

            exp_pnl = w_f * (sell_r - buy_c) + w_p * part_pnl
            exp_gold = w_f * tot_g + (1.0 - w_f) * buy_g

            reserve_basket = max(0.0, reserve_basket + exp_pnl / float(panel.basket_index[exec_idx]))
            gold_balance = max(0.0, gold_balance - exp_gold)
            total_gold_spent += exp_gold
            trades += 1
            r_tr = exp_pnl / max(buy_c, 1e-9)
            trade_rois.append(r_tr)
            if r_tr > 0:
                wins += 1

        eq_curve.append(reserve_basket)

    eq = np.array(eq_curve, dtype=np.float64)
    peaks = np.maximum.accumulate(eq)
    dd = np.where(peaks > 0, (peaks - eq) / peaks, 0.0)
    max_dd = float(np.max(dd)) if dd.size > 0 else 0.0
    final_ex = reserve_basket * float(panel.basket_index[-1])
    real_roi = (reserve_basket - init_basket) / max(init_basket, 1e-9)
    gain_100k = ((reserve_basket - init_basket) / (total_gold_spent / 100_000.0)) if total_gold_spent > 0 else 0.0

    return Stage1RunSummary(
        league=panel.league,
        slug=panel.slug,
        variant=variant,
        gold_scenario=gold_scenario,
        trades_executed=trades,
        subpath_counts={"no_inv_craft": trades},
        gold_blocked_hours=0,
        regime_hours={"abundant": 0, "transition": n_t, "tight": 0},
        initial_basket_units=round(init_basket, 4),
        final_basket_units=round(reserve_basket, 4),
        real_basket_roi=round(real_roi, 4),
        nominal_ex_roi=round((final_ex - initial_capital_ex) / initial_capital_ex, 4),
        total_gold_spent=int(round(total_gold_spent)),
        final_gold_balance=int(round(gold_balance)),
        real_basket_gain_per_100k_gold=round(gain_100k, 3),
        win_rate=round(wins / trades, 4) if trades > 0 else 0.0,
        mean_trade_roi=round(float(np.mean(trade_rois)), 4) if trade_rois else 0.0,
        max_drawdown_real=round(max_dd, 4),
    )


def export_stage6_lgbm_v2_artifacts(
    bundle: Stage6LgbmBaggedBundle,
    sample_ds: LeagueRecipeDataset,
    artifact_dir: Path,
    *,
    golden_count: int = 50,
) -> Path:
    """Export 3-seed bagged LightGBM v2 JSON trees + conformal shift + 50 full-precision golden fixtures."""
    artifact_dir.mkdir(parents=True, exist_ok=True)
    for k, (m50, m10) in enumerate(zip(bundle.models_q50, bundle.models_q10)):
        (artifact_dir / f"model_q50_seed{k}.json").write_text(json.dumps(m50.dump_model()), encoding="utf-8")
        (artifact_dir / f"model_q10_seed{k}.json").write_text(json.dumps(m10.dump_model()), encoding="utf-8")

    n_avail = sample_ds.X.shape[0]
    step = max(1, n_avail // max(1, golden_count))
    idxs = list(range(0, n_avail, step))[:golden_count]
    X_gold = sample_ds.X[idxs]
    p50_g, p10_g = bundle.predict(X_gold)
    fixtures = [
        {
            "index": int(k),
            "features": [float(v) for v in X_gold[j]],
            "pred_q50": float(p50_g[j]),
            "pred_q10": float(p10_g[j]),
        }
        for j, k in enumerate(idxs)
    ]
    (artifact_dir / "golden_fixtures.json").write_text(json.dumps(fixtures, indent=2), encoding="utf-8")

    manifest = {
        "schema_version": "2.0.0",
        "model_id": "stage6_lgbm_v2_bagged3_conformal",
        "exported_at_utc": datetime.now(timezone.utc).isoformat(),
        "feature_names": bundle.feature_names,
        "num_seeds": len(bundle.models_q50),
        "conformal_shift_q10": bundle.conformal_shift_q10,
        "train_leagues": bundle.train_leagues,
        "blind_test_league": bundle.test_league,
        "oos_metrics": bundle.oos_metrics,
        "q50_files": [f"model_q50_seed{k}.json" for k in range(len(bundle.models_q50))],
        "q10_files": [f"model_q10_seed{k}.json" for k in range(len(bundle.models_q10))],
        "golden_fixtures_file": "golden_fixtures.json",
    }
    mp = artifact_dir / "manifest.json"
    mp.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return mp
