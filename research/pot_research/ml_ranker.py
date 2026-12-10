"""Method #12: LightGBM Hourly Cross-Sectional Ranker & Quantile Regressor (q50 / q10)
with strict multi-season Walk-Forward validation (#27) and zero-dependency JSON artifact export.

Predicts next-executable-bar (B_{t+1}) realized 3-branch net ROI for deterministic recipe paths
using strictly causal <= B_{t-1} scale-invariant features:
  - Spread & momentum (obs spread, 24h z-score, 6h spread velocity, input/output returns)
  - 1-2 hop manual recipe-chain graph features (upstream/downstream neighbor spread, chain degree, family median)
  - Liquidity & Day-Ahead (#11) predicted volume ratio + hourly volatility
  - Gold friction ratio, optimal settlement gold ratio, season relative day, 24h/7d calendar harmonics, #22 MAD flags
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import lightgbm as lgb
import numpy as np

from pot_research.day_ahead import evaluate_day_ahead_models_on_panel
from pot_research.gold_fees import GoldFeeSchedule
from pot_research.gold_scheduler import (
    BatchCandidate,
    GoldRegimeController,
    GoldSchedulerConfig,
    GoldState,
    greedy_batch_schedule,
)
from pot_research.recipes import ResolvedRecipe
from pot_research.risk_guard import compute_hourly_tod_mad_anomalies
from pot_research.simulator import LeagueMarketPanel, _liquidity_branch_cfg, _slippage_frac
from pot_research.stage1_engine import (
    Stage1RunSummary,
    _divine_price_at,
    _expected_recipe_batch_obs,
    choose_optimal_settlement,
)

FEATURE_NAMES = [
    "obs_gross_spread",
    "spread_zscore_24h",
    "spread_change_6h",
    "in_ret_6h",
    "in_ret_24h",
    "out_ret_6h",
    "out_ret_24h",
    "log_vol_in",
    "log_vol_out",
    "log_vol_ratio_in_out",
    "hourly_vol_in",
    "hourly_vol_out",
    "day_ahead_pred_vol_ratio_in",
    "day_ahead_pred_vol_ratio_out",
    "gold_per_ex_buy",
    "gold_per_ex_sell_opt",
    "input_qty_log",
    "days_since_launch",
    "season_phase_num",
    "sin_hod",
    "cos_hod",
    "sin_dow",
    "cos_dow",
    "mad_anomaly_in",
    "mad_anomaly_out",
    "chain_upstream_spread",
    "chain_downstream_spread",
    "family_median_spread",
    "is_delirium_family",
    "is_splinter_family",
]


@dataclass
class LeagueRecipeDataset:
    league: str
    slug: str
    X: np.ndarray  # [N, F]
    y_roi: np.ndarray  # [N] realized B_{t+1} 3-branch expected net ROI
    t_idx: np.ndarray  # [N] decision hour index
    recipe_idx: np.ndarray  # [N] index into recipes list
    meta_rows: list[dict[str, Any]]  # Minimal metadata for simulation replay


def build_league_recipe_dataset(
    panel: LeagueMarketPanel,
    recipes: list[ResolvedRecipe],
    fee_schedule: GoldFeeSchedule,
    risk_cfg: dict[str, Any],
    *,
    anomaly_mask: np.ndarray | None = None,
    pred_log_vol: np.ndarray | None = None,
    delay_hours: int = 1,
) -> LeagueRecipeDataset:
    """Extract strictly causal <= B_{t-1} features and B_{t+1} 3-branch realized net ROI labels."""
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

    # Build 1-hop recipe chain adjacency (upstream recipe producing my input; downstream recipe consuming my output)
    by_output: dict[str, int] = {rec.output_asset_id: r_i for r_i, rec, _, _ in indexed}
    by_input: dict[str, int] = {rec.input_asset_id: r_i for r_i, rec, _, _ in indexed}
    upstream_of: dict[int, int] = {}
    downstream_of: dict[int, int] = {}
    for r_i, rec, _, _ in indexed:
        if rec.input_asset_id in by_output:
            upstream_of[r_i] = by_output[rec.input_asset_id]
        if rec.output_asset_id in by_input:
            downstream_of[r_i] = by_input[rec.output_asset_id]

    # Precompute gross spread matrix [T, R] for fast rolling z-scores & 1-hop chain graph features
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

    X_rows: list[list[float]] = []
    y_rows: list[float] = []
    t_rows: list[int] = []
    r_rows: list[int] = []
    meta_rows: list[dict[str, Any]] = []

    for t in range(25, n_t - delay_hours):
        obs = t - 1
        exec_idx = t + delay_hours

        # Family median observed spreads at B_{t-1}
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

            # Label: realized 3-branch expected net ROI strictly at B_{t+delay_hours}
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

            # Causal features strictly <= obs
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
                pay_asset_id="exalted",
                pay_qty=unit_in_ex,
                pay_category="currency",
                pay_price_ex=1.0,
                receive_asset_id=rec.input_asset_id,
                receive_qty=rec.input_qty,
                receive_category=rec.input_category,
                receive_price_ex=float(p_in_obs),
            )
            _, _, sell_g_opt = choose_optimal_settlement(panel, obs, unit_out_ex, fee_schedule)

            up_s = spread_mat[obs, upstream_of[r_i]] if r_i in upstream_of else np.nan
            dn_s = spread_mat[obs, downstream_of[r_i]] if r_i in downstream_of else np.nan

            feat = [
                float(obs_s),
                s_z24,
                s_chg6,
                safe_ret(in_i, 6),
                safe_ret(in_i, 24),
                safe_ret(out_i, 6),
                safe_ret(out_i, 24),
                lv_in,
                lv_out,
                lv_in - lv_out,
                float(panel.hourly_vol[obs, in_i]),
                float(panel.hourly_vol[obs, out_i]),
                da_ratio_in,
                da_ratio_out,
                buy_g / max(unit_in_ex, 1e-6),
                sell_g_opt / max(unit_out_ex, 1e-6),
                math.log1p(rec.input_qty),
                days_since,
                phase_num,
                math.sin(2.0 * math.pi * hod / 24.0),
                math.cos(2.0 * math.pi * hod / 24.0),
                math.sin(2.0 * math.pi * dow / 7.0),
                math.cos(2.0 * math.pi * dow / 7.0),
                1.0 if anomaly_mask[obs, in_i] else 0.0,
                1.0 if anomaly_mask[obs, out_i] else 0.0,
                float(up_s) if math.isfinite(up_s) else 0.0,
                float(dn_s) if math.isfinite(dn_s) else 0.0,
                float(fam_med.get(rec.family, obs_s)),
                1.0 if rec.family == "delirium_emotion_3to1" else 0.0,
                1.0 if rec.family == "splinter_combine" else 0.0,
            ]
            X_rows.append(feat)
            y_rows.append(realized_roi)
            t_rows.append(t)
            r_rows.append(r_i)
            meta_rows.append({"t": t, "r_i": r_i})

    X = np.array(X_rows, dtype=np.float64) if X_rows else np.zeros((0, len(FEATURE_NAMES)), dtype=np.float64)
    return LeagueRecipeDataset(
        league=panel.league,
        slug=panel.slug,
        X=X,
        y_roi=np.array(y_rows, dtype=np.float64),
        t_idx=np.array(t_rows, dtype=np.int64),
        recipe_idx=np.array(r_rows, dtype=np.int64),
        meta_rows=meta_rows,
    )


@dataclass
class QuantileLGBMBundle:
    model_q50: lgb.Booster
    model_q10: lgb.Booster
    feature_names: list[str]
    train_leagues: list[str]
    test_league: str
    oos_metrics: dict[str, float] = field(default_factory=dict)

    def predict(self, X: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        q50 = self.model_q50.predict(X)
        q10 = self.model_q10.predict(X)
        return np.asarray(q50, dtype=np.float64), np.asarray(q10, dtype=np.float64)


def train_quantile_lgbm(
    train_datasets: list[LeagueRecipeDataset],
    val_dataset: LeagueRecipeDataset,
    *,
    num_boost_round: int = 180,
    seed: int = 42,
) -> QuantileLGBMBundle:
    """Train LightGBM q50 (median ROI) and q10 (downside tail ROI) strictly on prior seasons."""
    X_tr = np.vstack([d.X for d in train_datasets if d.X.shape[0] > 0])
    y_tr = np.concatenate([d.y_roi for d in train_datasets if d.X.shape[0] > 0])

    base_params = {
        "boosting_type": "gbdt",
        "learning_rate": 0.04,
        "num_leaves": 31,
        "min_child_samples": 40,
        "subsample": 0.8,
        "subsample_freq": 1,
        "colsample_bytree": 0.8,
        "reg_alpha": 1.0,
        "reg_lambda": 5.0,
        "verbosity": -1,
        "seed": seed,
        "n_jobs": 4,
    }

    dtrain_50 = lgb.Dataset(X_tr, label=y_tr, feature_name=FEATURE_NAMES)
    m50 = lgb.train(
        {**base_params, "objective": "quantile", "alpha": 0.50, "metric": "quantile"},
        dtrain_50,
        num_boost_round=num_boost_round,
    )

    dtrain_10 = lgb.Dataset(X_tr, label=y_tr, feature_name=FEATURE_NAMES)
    m10 = lgb.train(
        {**base_params, "objective": "quantile", "alpha": 0.10, "metric": "quantile"},
        dtrain_10,
        num_boost_round=num_boost_round,
    )

    # Evaluate strict OOS statistical accuracy on val_dataset
    q50_pred = np.asarray(m50.predict(val_dataset.X), dtype=np.float64)
    q10_pred = np.asarray(m10.predict(val_dataset.X), dtype=np.float64)
    y_val = val_dataset.y_roi
    mae_q50 = float(np.mean(np.abs(y_val - q50_pred))) if y_val.size > 0 else 0.0
    corr_q50 = float(np.corrcoef(y_val, q50_pred)[0, 1]) if (y_val.size > 2 and np.std(q50_pred) > 1e-9) else 0.0
    q10_coverage = float(np.mean(y_val < q10_pred)) if y_val.size > 0 else 0.0
    # Top-20% predicted bucket mean realized ROI vs Bottom-20%
    if y_val.size >= 20:
        hi_thr = float(np.quantile(q50_pred, 0.80))
        lo_thr = float(np.quantile(q50_pred, 0.20))
        top20_roi = float(np.mean(y_val[q50_pred >= hi_thr]))
        bot20_roi = float(np.mean(y_val[q50_pred <= lo_thr]))
    else:
        top20_roi, bot20_roi = 0.0, 0.0

    return QuantileLGBMBundle(
        model_q50=m50,
        model_q10=m10,
        feature_names=list(FEATURE_NAMES),
        train_leagues=[d.league for d in train_datasets],
        test_league=val_dataset.league,
        oos_metrics={
            "n_train": int(y_tr.size),
            "n_test": int(y_val.size),
            "oos_mae_q50": round(mae_q50, 4),
            "oos_corr_q50": round(corr_q50, 4),
            "oos_q10_empirical_tail_rate": round(q10_coverage, 4),
            "oos_top20pct_mean_roi": round(top20_roi, 4),
            "oos_bot20pct_mean_roi": round(bot20_roi, 4),
        },
    )


def simulate_ml_guided_s1b(
    panel: LeagueMarketPanel,
    recipes: list[ResolvedRecipe],
    dataset: LeagueRecipeDataset,
    bundle: QuantileLGBMBundle,
    fee_schedule: GoldFeeSchedule,
    risk_cfg: dict[str, Any],
    *,
    variant: str,
    gold_scenario: str,
    initial_capital_ex: float = 1000.0,
    initial_gold: float = 150_000.0,
    hourly_gold_income: float = 50_000.0 / 24.0,
    q10_tail_weight: float = 0.25,
    min_pred_q50: float = 0.015,
    min_pred_q10: float = -0.15,
    anomaly_mask: np.ndarray | None = None,
    delay_hours: int = 1,
) -> Stage1RunSummary:
    """Run S1b gold scheduler (#17/#18/#19) driven by OOS LightGBM q50/q10 predictions."""
    q50_all, q10_all = bundle.predict(dataset.X)
    pred_lookup: dict[tuple[int, int], tuple[float, float]] = {}
    for i in range(dataset.X.shape[0]):
        pred_lookup[(int(dataset.t_idx[i]), int(dataset.recipe_idx[i]))] = (float(q50_all[i]), float(q10_all[i]))

    n_t = len(panel.hours)
    max_part = float(risk_cfg["slippage_model"]["max_hourly_volume_participation"])
    indexed = [
        (r_i, rec, panel.asset_index[rec.input_asset_id], panel.asset_index[rec.output_asset_id])
        for r_i, rec in enumerate(recipes)
        if rec.input_asset_id in panel.asset_index and rec.output_asset_id in panel.asset_index
    ]

    init_basket = initial_capital_ex / float(panel.basket_index[0])
    reserve_basket = init_basket
    sched_cfg = GoldSchedulerConfig()
    gold_state = GoldState(balance=initial_gold, buffer=min(sched_cfg.buffer_gold, initial_gold * 0.05))
    controller = GoldRegimeController(sched_cfg, initial_gold)

    trade_rois: list[float] = []
    eq_curve: list[float] = [init_basket]
    total_gold_spent = 0.0
    gold_blocked = 0
    regime_hours = {"abundant": 0, "transition": 0, "tight": 0}
    trades_exec = 0

    for t in range(25, n_t - delay_hours):
        obs = t - 1
        exec_idx = t + delay_hours
        gold_state.balance += hourly_gold_income
        gold_state.locked = 0.0

        liquid_ex = reserve_basket * float(panel.basket_index[obs])
        div_px = _divine_price_at(panel, obs)
        max_cap = liquid_ex * 0.25

        cands: list[BatchCandidate] = []
        for r_i, rec, in_i, out_i in indexed:
            if anomaly_mask is not None and (anomaly_mask[obs, in_i] or anomaly_mask[obs, out_i]):
                continue
            pred = pred_lookup.get((t, r_i))
            if pred is None:
                continue
            p_q50, p_q10 = pred
            # Strict ML quantile gate: positive median & bounded downside tail
            if p_q50 < min_pred_q50 or p_q10 < min_pred_q10:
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
            _, cap_req, exp_gold, worst_gold, settle_id = est

            # Risk-adjusted predicted incremental profit driven by LightGBM q50 & q10
            risk_adj_roi = p_q50 + q10_tail_weight * min(0.0, p_q10)
            if risk_adj_roi <= 0.0:
                continue
            ml_profit_ex = cap_req * risk_adj_roi
            max_b = max(1, min(6, int(math.floor((min(v_in, v_out) * max_part) / max(float(p_in) * rec.input_qty, 1e-6)))))
            for b in range(max_b):
                cands.append(
                    BatchCandidate(
                        candidate_id=f"ml:{rec.id}:{b}",
                        recipe_id=rec.id,
                        subpath="no_inv_craft",
                        batch_index=b,
                        expected_profit_ex=ml_profit_ex,
                        capital_hours_ex=max(cap_req * 2.0, 1.0),
                        capital_required_ex=cap_req,
                        expected_gold_cost=exp_gold,
                        worst_node_gold=worst_gold,
                        settlement_asset_id=settle_id,
                        payload=(rec, in_i, out_i),
                    )
                )

        if not cands:
            regime_hours[controller.regime.value] += 1
            eq_curve.append(reserve_basket)
            continue

        selected, reg_now, _ = greedy_batch_schedule(
            cands,
            available_capital_ex=max_cap,
            gold_state=gold_state,
            controller=controller,
            divine_price_ex=div_px,
            max_selected_batches=8,
        )
        regime_hours[reg_now.value] += 1
        if not selected:
            gold_blocked += 1
            eq_curve.append(reserve_basket)
            continue

        for cand in selected:
            rec, in_i, out_i = cand.payload  # type: ignore[misc]
            p_in_e = panel.prices[exec_idx, in_i]
            p_out_e = panel.prices[exec_idx, out_i]
            if not (math.isfinite(p_in_e) and math.isfinite(p_out_e) and p_in_e > 0 and p_out_e > 0):
                continue
            v_in_e = float(panel.vol_ex[exec_idx, in_i]) if math.isfinite(panel.vol_ex[exec_idx, in_i]) else 0.0
            v_out_e = float(panel.vol_ex[exec_idx, out_i]) if math.isfinite(panel.vol_ex[exec_idx, out_i]) else 0.0
            in_not = float(p_in_e) * rec.input_qty
            out_not = float(p_out_e) * rec.output_qty
            s_in = _slippage_frac(risk_cfg, float(panel.hourly_vol[exec_idx, in_i]), in_not, v_in_e)
            s_out = _slippage_frac(risk_cfg, float(panel.hourly_vol[exec_idx, out_i]), out_not, v_out_e)
            buy_c = in_not * (1.0 + s_in)
            sell_r = out_not * (1.0 - s_out)
            _, _, sell_g = choose_optimal_settlement(panel, exec_idx, sell_r, fee_schedule)
            buy_g = fee_schedule.leg_gold_cost(
                pay_asset_id="exalted",
                pay_qty=buy_c,
                pay_category="currency",
                pay_price_ex=1.0,
                receive_asset_id=rec.input_asset_id,
                receive_qty=rec.input_qty,
                receive_category=rec.input_category,
                receive_price_ex=float(p_in_e),
            )
            _, bcfg = _liquidity_branch_cfg(risk_cfg, min(v_in_e, v_out_e) if (v_in_e > 0 and v_out_e > 0) else max(v_in_e, v_out_e))
            w_f, w_p, w_z = float(bcfg["full_fill_prob"]), float(bcfg["partial_fill_prob"]), float(bcfg["zero_fill_prob"])
            pr = float(bcfg["partial_fill_ratio"])
            exo = float(bcfg["orphan_unwind_extra_slippage_bps"]) / 10_000.0
            oq = max(1, int(math.floor(rec.input_qty * pr))) if rec.input_qty > 1 else 0
            orphan_rev = oq * float(p_in_e) * max(0.1, 1.0 - s_in - exo)
            part_pnl = orphan_rev - oq * float(p_in_e) * (1.0 + s_in)
            _, _, part_eg = choose_optimal_settlement(panel, exec_idx, orphan_rev, fee_schedule)
            exp_pnl = w_f * (sell_r - buy_c) + w_p * part_pnl
            exp_g = w_f * (buy_g + sell_g) + w_p * (buy_g + part_eg) + w_z * buy_g
            if gold_state.balance < max(buy_g + sell_g, buy_g + part_eg) or reserve_basket * float(panel.basket_index[exec_idx]) < buy_c * 0.25:
                continue

            reserve_basket = max(0.0, reserve_basket + exp_pnl / float(panel.basket_index[exec_idx]))
            gold_state.balance = max(0.0, gold_state.balance - exp_g)
            total_gold_spent += exp_g
            trade_rois.append(exp_pnl / max(buy_c, 1e-9))
            trades_exec += 1

        eq_curve.append(reserve_basket)

    eq = np.array(eq_curve, dtype=np.float64)
    peaks = np.maximum.accumulate(eq)
    dd = np.where(peaks > 0, (peaks - eq) / peaks, 0.0)
    max_dd = float(np.max(dd)) if dd.size > 0 else 0.0
    rois = np.array(trade_rois, dtype=np.float64) if trade_rois else np.array([], dtype=np.float64)
    wins = int(np.sum(rois > 0)) if rois.size > 0 else 0
    real_roi = (reserve_basket - init_basket) / max(init_basket, 1e-9)
    end_ex = reserve_basket * float(panel.basket_index[-1])
    nom_roi = (end_ex - initial_capital_ex) / max(initial_capital_ex, 1e-9)
    gain_100k = ((reserve_basket - init_basket) / (total_gold_spent / 100_000.0)) if total_gold_spent > 0 else 0.0

    return Stage1RunSummary(
        league=panel.league,
        slug=panel.slug,
        variant=variant,
        gold_scenario=gold_scenario,
        trades_executed=trades_exec,
        subpath_counts={"inv_output_sell_first": 0, "inv_input_craft": 0, "no_inv_craft": trades_exec, "neg_spread_substitute": 0},
        gold_blocked_hours=gold_blocked,
        regime_hours=regime_hours,
        initial_basket_units=round(init_basket, 2),
        final_basket_units=round(reserve_basket, 2),
        real_basket_roi=round(real_roi, 4),
        nominal_ex_roi=round(nom_roi, 4),
        total_gold_spent=int(round(total_gold_spent)),
        final_gold_balance=int(round(gold_state.balance)),
        real_basket_gain_per_100k_gold=round(gain_100k, 3),
        win_rate=round(wins / len(trade_rois), 4) if trade_rois else 0.0,
        mean_trade_roi=round(float(np.mean(rois)), 4) if rois.size > 0 else 0.0,
        max_drawdown_real=round(max_dd, 4),
    )


def export_lgbm_bundle_artifacts(
    bundle: QuantileLGBMBundle,
    sample_dataset: LeagueRecipeDataset,
    artifact_dir: Path,
    *,
    golden_count: int = 50,
) -> Path:
    """Export zero-dependency JSON tree dumps + manifest + 50 golden inference fixtures for TS parity."""
    artifact_dir.mkdir(parents=True, exist_ok=True)
    m50_dump = bundle.model_q50.dump_model()
    m10_dump = bundle.model_q10.dump_model()
    (artifact_dir / "model_q50.json").write_text(json.dumps(m50_dump), encoding="utf-8")
    (artifact_dir / "model_q10.json").write_text(json.dumps(m10_dump), encoding="utf-8")

    # Feature importance summary
    imp = bundle.model_q50.feature_importance(importance_type="gain")
    top_feats = sorted(
        [(name, round(float(val), 2)) for name, val in zip(bundle.feature_names, imp)],
        key=lambda x: -x[1],
    )[:15]

    # Golden inference parity fixtures
    n_avail = sample_dataset.X.shape[0]
    step = max(1, n_avail // max(1, golden_count))
    idxs = list(range(0, n_avail, step))[:golden_count]
    X_gold = sample_dataset.X[idxs]
    q50_gold, q10_gold = bundle.predict(X_gold)
    fixtures = [
        {
            "index": int(k),
            "features": [float(v) for v in X_gold[j]],
            "pred_q50": float(q50_gold[j]),
            "pred_q10": float(q10_gold[j]),
        }
        for j, k in enumerate(idxs)
    ]
    (artifact_dir / "golden_fixtures.json").write_text(json.dumps(fixtures, indent=2), encoding="utf-8")

    manifest = {
        "schema_version": "1.0.0",
        "model_id": "stage3_lgbm_recipe_quantile_v1",
        "exported_at_utc": datetime.now(timezone.utc).isoformat(),
        "feature_names": bundle.feature_names,
        "train_leagues": bundle.train_leagues,
        "blind_test_league": bundle.test_league,
        "oos_metrics": bundle.oos_metrics,
        "top_features_by_gain": top_feats,
        "files": ["model_q50.json", "model_q10.json", "golden_fixtures.json"],
    }
    manifest_path = artifact_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest_path
