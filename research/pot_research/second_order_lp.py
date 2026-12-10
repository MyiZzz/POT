"""Method #7: Post-Shock Second-Order Transmission via Recipe Bipartite Graph & Local Projection (Jorda LP).

Given deterministic recipe edges (upstream input -> downstream output):
  1. Detect positive demand shocks on downstream outputs at B_{t-1} (price jump + volume surge via Method #22).
  2. Estimate Local Projection impulse response of upstream bottleneck input excess return
     (relative to same-category unlinked control group) over horizons h in {1, 2, 3, 6, 12} hours
     strictly starting AFTER B_{t+1} (1h execution blind zone).
  3. Test whether post-shock lagged upstream catch-up produces positive net ROI after slippage & gold.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

import numpy as np

from pot_research.gold_fees import GoldFeeSchedule
from pot_research.recipes import ResolvedRecipe
from pot_research.simulator import LeagueMarketPanel, _slippage_frac
from pot_research.stage1_engine import choose_optimal_settlement


@dataclass(frozen=True)
class LocalProjectionHorizon:
    horizon_hours: int
    n_events: int
    beta_excess_ret: float
    t_stat: float
    mean_net_trade_roi_after_slip: float


@dataclass
class SecondOrderLPReport:
    league: str
    slug: str
    recipe_edges_tested: int
    total_downstream_shocks: int
    horizons: list[LocalProjectionHorizon]


def run_second_order_local_projection(
    panel: LeagueMarketPanel,
    recipes: list[ResolvedRecipe],
    anomaly_mask: np.ndarray,
    fee_schedule: GoldFeeSchedule,
    risk_cfg: dict[str, Any],
    *,
    horizons: tuple[int, ...] = (1, 2, 3, 6, 12),
    min_downstream_jump: float = 0.10,
    max_upstream_already_moved: float = 0.04,
) -> SecondOrderLPReport:
    """Measure lagged upstream catch-up after downstream demand shocks (strictly B_{t+1} -> B_{t+1+h})."""
    n_t = len(panel.hours)
    with np.errstate(divide="ignore", invalid="ignore"):
        log_p = np.where(panel.prices > 0, np.log(panel.prices), np.nan)

    # Precompute category median 1h log returns as control benchmark
    cat_indices: dict[str, list[int]] = {}
    for idx, cat in enumerate(panel.asset_categories):
        cat_indices.setdefault(cat, []).append(idx)

    indexed = [
        (r, panel.asset_index[r.input_asset_id], panel.asset_index[r.output_asset_id])
        for r in recipes
        if r.input_asset_id in panel.asset_index and r.output_asset_id in panel.asset_index
    ]

    # Collect (event_t, in_idx, out_idx, shock_size, upstream_prior_ret)
    events: list[tuple[int, int, int, float, float]] = []
    max_h = max(horizons)

    for t in range(26, n_t - max_h - 2):
        obs = t - 1
        for rec, in_i, out_i in indexed:
            # Downstream positive demand shock at B_{t-1}: anomalous AND jumped >= min_downstream_jump in past 3h
            if not anomaly_mask[obs, out_i]:
                continue
            lp_out_now = log_p[obs, out_i]
            lp_out_prev = log_p[obs - 3, out_i]
            lp_in_now = log_p[obs, in_i]
            lp_in_prev = log_p[obs - 3, in_i]
            if not all(math.isfinite(x) for x in (lp_out_now, lp_out_prev, lp_in_now, lp_in_prev)):
                continue
            out_jump = float(lp_out_now - lp_out_prev)
            in_move = float(lp_in_now - lp_in_prev)
            # Downstream spiked, upstream bottleneck has NOT caught up yet!
            if out_jump >= min_downstream_jump and in_move <= max_upstream_already_moved:
                events.append((t, in_i, out_i, out_jump, in_move))

    # Build Local Projection OLS per horizon h:
    # y_{i, t+1 -> t+1+h} - ctrl_{cat, t+1 -> t+1+h} = alpha + beta * shock + gamma * prior_in_move
    horizon_results: list[LocalProjectionHorizon] = []
    for h in horizons:
        ys: list[float] = []
        xs: list[list[float]] = []
        net_rois: list[float] = []

        for t, in_i, out_i, shock, prior_in in events:
            entry_idx = t + 1  # Strict 1h blind-zone fill
            exit_idx = entry_idx + h
            p_entry = panel.prices[entry_idx, in_i]
            p_exit = panel.prices[exit_idx, in_i]
            if not (math.isfinite(p_entry) and math.isfinite(p_exit) and p_entry > 0 and p_exit > 0):
                continue

            # Control group: same-category assets excluding both in_i and out_i
            cat = panel.asset_categories[in_i]
            ctrl_idxs = [c for c in cat_indices.get(cat, []) if c != in_i and c != out_i]
            ctrl_rets = []
            for c_i in ctrl_idxs:
                ce, cx = log_p[entry_idx, c_i], log_p[exit_idx, c_i]
                if math.isfinite(ce) and math.isfinite(cx):
                    ctrl_rets.append(float(cx - ce))
            ctrl_med = float(np.median(ctrl_rets)) if ctrl_rets else 0.0

            up_ret = float(log_p[exit_idx, in_i] - log_p[entry_idx, in_i])
            excess = up_ret - ctrl_med
            ys.append(excess)
            xs.append([1.0, shock, prior_in])

            # Net trade ROI after directional slippage & basket deflation
            v_e = float(panel.vol_ex[entry_idx, in_i]) if math.isfinite(panel.vol_ex[entry_idx, in_i]) else 0.0
            v_x = float(panel.vol_ex[exit_idx, in_i]) if math.isfinite(panel.vol_ex[exit_idx, in_i]) else 0.0
            slip_e = _slippage_frac(risk_cfg, float(panel.hourly_vol[entry_idx, in_i]), 100.0, v_e)
            slip_x = _slippage_frac(risk_cfg, float(panel.hourly_vol[exit_idx, in_i]), 100.0, v_x)
            b_ratio = float(panel.basket_index[entry_idx] / panel.basket_index[exit_idx])
            net_r = ((float(p_exit) * (1.0 - slip_x)) / (float(p_entry) * (1.0 + slip_e))) * b_ratio - 1.0
            net_rois.append(net_r)

        n_ev = len(ys)
        if n_ev >= 8:
            X = np.array(xs, dtype=np.float64)
            Y = np.array(ys, dtype=np.float64)
            coef, _, _, _ = np.linalg.lstsq(X, Y, rcond=None)
            resid = Y - X @ coef
            dof = max(1, n_ev - X.shape[1])
            s2 = float(np.dot(resid, resid) / dof)
            cov = s2 * np.linalg.pinv(X.T @ X)
            se_beta = math.sqrt(max(float(cov[1, 1]), 1e-18))
            beta = float(coef[1])
            t_stat = beta / se_beta
            # Use median net ROI (immune to single-bar thin-book price glitches)
            mean_net = float(np.median(net_rois))
        else:
            beta, t_stat, mean_net = 0.0, 0.0, 0.0

        horizon_results.append(
            LocalProjectionHorizon(
                horizon_hours=h,
                n_events=n_ev,
                beta_excess_ret=round(beta, 4),
                t_stat=round(t_stat, 3),
                mean_net_trade_roi_after_slip=round(mean_net, 4),
            )
        )

    return SecondOrderLPReport(
        league=panel.league,
        slug=panel.slug,
        recipe_edges_tested=len(indexed),
        total_downstream_shocks=len(events),
        horizons=horizon_results,
    )
