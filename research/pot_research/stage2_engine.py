"""Stage 2 Statistical Arbitrage & Black-Swan Risk Ablation Engine.

Implements:
  - Method #5 + #8 + #9 + #10: Non-negative slow pairs trading (Cointegration/ECM + OU blind-zone filter + Rate-limited Kalman)
  - Method #6: Cross-sectional factor residual reversion (inventory rotation with turnover & gold gates)
  - Method #22 + #23 + #24: Time-of-day MAD anomaly detector + Two-sided CUSUM + Six hard risk controls & stress sizing
  - Combined portfolio ablation against Stage 1 champion (S1b) under shared #17/#18/#19 gold scheduler
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any

import numpy as np

from pot_research.gold_fees import GoldFeeSchedule
from pot_research.gold_scheduler import (
    GoldRegime,
    GoldRegimeController,
    GoldSchedulerConfig,
    GoldState,
)
from pot_research.recipes import ResolvedRecipe
from pot_research.risk_guard import (
    HardRiskConfig,
    TwoSidedCUSUM,
    compute_hourly_tod_mad_anomalies,
    season_end_scale_factor,
    stress_inverted_max_notional_ex,
)
from pot_research.simulator import LeagueMarketPanel, _slippage_frac
from pot_research.stage1_engine import _divine_price_at, choose_optimal_settlement, run_stage1_variant
from pot_research.stat_models import (
    CointegrationResult,
    RateLimitedKalmanPairFilter,
    engle_granger_ecm_test,
    ou_expected_convergence,
)

ELIGIBLE_PAIR_CATEGORIES = {
    "currency",
    "delirium",
    "runes",
    "fragments",
    "essences",
    "breach",
    "ritual",
    "ultimatum",
    "expedition",
}


@dataclass
class Stage2RunSummary:
    league: str
    slug: str
    variant: str
    gold_scenario: str
    trades_executed: int
    stop_losses: int
    cusum_breaks: int
    time_stops: int
    anomaly_skips: int
    ou_filter_skips: int
    initial_basket_units: float
    final_basket_units: float
    real_basket_roi: float
    real_sharpe_hourly_ann: float
    real_calmar: float
    total_gold_spent: int
    real_basket_gain_per_100k_gold: float
    win_rate: float
    mean_trade_real_roi: float
    median_trade_real_roi: float
    p10_trade_real_roi: float
    max_drawdown_real: float
    extra: dict[str, Any] = field(default_factory=dict)


@dataclass
class ActivePairState:
    pair_key: str
    a_idx: int
    b_idx: int
    coint: CointegrationResult
    kalman: RateLimitedKalmanPairFilter
    cusum: TwoSidedCUSUM
    cooldown_until: int = -1


@dataclass
class OpenLongPosition:
    key: str
    strategy: str  # "pairs" | "xs_reversion"
    asset_idx: int
    asset_id: str
    qty: int
    entry_idx: int
    entry_cost_basket: float
    entry_price_ex: float
    entry_sigma: float  # Frozen spread/residual scale sigma_0 (#24 Gate 2)
    entry_z: float
    half_life_hours: float
    max_hold_hours: int
    pair_key: str | None = None


def _discover_cointegrated_pairs(
    panel: LeagueMarketPanel,
    obs: int,
    *,
    lookback_hours: int = 168,
    min_hourly_vol_ex: float = 300.0,
    min_price_ex: float = 1.5,
    max_assets_per_cat: int = 10,
    max_total_pairs: int = 12,
) -> list[ActivePairState]:
    """Strictly causal cointegration scan on [obs - lookback_hours, obs] within each economic category."""
    start = max(0, obs - lookback_hours + 1)
    if obs - start < 72:
        return []

    win_p = panel.prices[start : obs + 1]
    win_v = panel.vol_ex[start : obs + 1]

    # Group liquid, non-bubblegum assets by category
    by_cat: dict[str, list[tuple[float, int]]] = {}
    for a_idx, (aid, cat) in enumerate(zip(panel.asset_ids, panel.asset_categories)):
        if aid == "exalted" or cat not in ELIGIBLE_PAIR_CATEGORIES:
            continue
        p_now = panel.prices[obs, a_idx]
        if not (math.isfinite(p_now) and p_now >= min_price_ex):
            continue
        col_p = win_p[:, a_idx]
        if np.sum(np.isfinite(col_p) & (col_p > 0)) < int(0.85 * (obs - start + 1)):
            continue
        col_v = win_v[:, a_idx]
        finite_v = col_v[np.isfinite(col_v) & (col_v > 0)]
        if finite_v.size < 24:
            continue
        med_v = float(np.median(finite_v))
        if med_v < min_hourly_vol_ex:
            continue
        by_cat.setdefault(cat, []).append((med_v, a_idx))

    found: list[tuple[float, ActivePairState]] = []
    with np.errstate(divide="ignore", invalid="ignore"):
        log_win = np.where(win_p > 0, np.log(win_p), np.nan)

    for cat, items in by_cat.items():
        items.sort(key=lambda x: -x[0])
        top_idxs = [idx for _, idx in items[:max_assets_per_cat]]
        for i in range(len(top_idxs)):
            for j in range(i + 1, len(top_idxs)):
                a_idx = top_idxs[i]
                b_idx = top_idxs[j]
                res = engle_granger_ecm_test(
                    log_win[:, a_idx],
                    log_win[:, b_idx],
                    min_obs=72,
                    adf_t_threshold=-2.85,
                    min_half_life=3.0,
                    max_half_life=48.0,
                )
                if not res.passed:
                    continue
                pair_key = f"{panel.asset_ids[a_idx]}::{panel.asset_ids[b_idx]}"
                kf = RateLimitedKalmanPairFilter(
                    alpha0=res.alpha,
                    beta0=res.beta,
                    obs_var=max(res.residual_std ** 2, 1e-4),
                )
                cusum = TwoSidedCUSUM(slack_k=0.5, threshold_h=4.5)
                # Score stronger cointegration (more negative ADF t-stat) higher
                found.append((res.adf_t_stat, ActivePairState(pair_key, a_idx, b_idx, res, kf, cusum)))

    found.sort(key=lambda pair: (pair[0], pair[1].pair_key))
    return [st for _, st in found[:max_total_pairs]]


def _annualized_sharpe_and_dd(equity_curve: list[float]) -> tuple[float, float, float]:
    eq = np.array(equity_curve, dtype=np.float64)
    if eq.size < 3:
        return 0.0, 0.0, 0.0
    peaks = np.maximum.accumulate(eq)
    dd = np.where(peaks > 0, (peaks - eq) / peaks, 0.0)
    max_dd = float(np.max(dd))
    with np.errstate(divide="ignore", invalid="ignore"):
        rets = np.diff(eq) / np.maximum(eq[:-1], 1e-9)
    rets = rets[np.isfinite(rets)]
    if rets.size < 10 or float(np.std(rets)) <= 1e-12:
        sharpe = 0.0
    else:
        # Annualized using 24*90 ~ 2160h league scale (consistent cross-variant Sharpe ratio)
        sharpe = float((np.mean(rets) / np.std(rets)) * math.sqrt(2160.0))
    total_roi = (eq[-1] - eq[0]) / max(eq[0], 1e-9)
    calmar = (total_roi / max(max_dd, 0.01)) if max_dd > 0 else total_roi * 100.0
    return sharpe, max_dd, calmar


def run_pairs_strategy(
    panel: LeagueMarketPanel,
    fee_schedule: GoldFeeSchedule,
    risk_cfg: dict[str, Any],
    *,
    variant: str,
    gold_scenario: str,
    use_ou_filter: bool = True,
    use_kalman: bool = True,
    use_hard_risk: bool = True,
    anomaly_mask: np.ndarray | None = None,
    initial_capital_ex: float = 1000.0,
    initial_gold: float = 150_000.0,
    hourly_gold_income: float = 50_000.0 / 24.0,
    delay_hours: int = 1,
    gold_multiplier: float = 1.0,
) -> Stage2RunSummary:
    """Run Method #5 non-negative slow pairs trading under strict B_{t-1} -> B_{t+1} clock."""
    n_t = len(panel.hours)
    init_basket = initial_capital_ex / float(panel.basket_index[0])
    reserve_basket = init_basket

    sched_cfg = GoldSchedulerConfig()
    gold_state = GoldState(balance=initial_gold, buffer=min(sched_cfg.buffer_gold, initial_gold * 0.05))
    controller = GoldRegimeController(sched_cfg, initial_gold)
    hard_cfg = HardRiskConfig()

    if anomaly_mask is None:
        anomaly_mask, _ = compute_hourly_tod_mad_anomalies(panel.prices, panel.vol_ex, panel.hours)

    with np.errstate(divide="ignore", invalid="ignore"):
        log_prices = np.where(panel.prices > 0, np.log(panel.prices), np.nan)
    log_rets = np.full_like(log_prices, np.nan)
    log_rets[1:] = log_prices[1:] - log_prices[:-1]

    active_pairs: dict[str, ActivePairState] = {}
    open_positions: dict[str, OpenLongPosition] = {}

    trade_real_rois: list[float] = []
    equity_curve: list[float] = [init_basket]
    total_gold_spent = 0.0
    stop_losses = 0
    cusum_breaks = 0
    time_stops = 0
    anomaly_skips = 0
    ou_filter_skips = 0

    def mark_total_basket(idx: int) -> float:
        inv_ex = 0.0
        for pos in open_positions.values():
            p = panel.prices[idx, pos.asset_idx]
            if math.isfinite(p) and p > 0:
                inv_ex += pos.qty * float(p)
        return reserve_basket + inv_ex / float(panel.basket_index[idx])

    def close_position(pos: OpenLongPosition, exec_idx: int, reason: str) -> None:
        nonlocal reserve_basket, total_gold_spent, stop_losses, cusum_breaks, time_stops
        p_sell = panel.prices[exec_idx, pos.asset_idx]
        if not (math.isfinite(p_sell) and p_sell > 0):
            p_sell = pos.entry_price_ex
        v_e = float(panel.vol_ex[exec_idx, pos.asset_idx]) if math.isfinite(panel.vol_ex[exec_idx, pos.asset_idx]) else 0.0
        slip = _slippage_frac(risk_cfg, float(panel.hourly_vol[exec_idx, pos.asset_idx]), pos.qty * float(p_sell), v_e)
        rev_ex = pos.qty * float(p_sell) * (1.0 - slip)
        _, _, sell_g = choose_optimal_settlement(panel, exec_idx, rev_ex, fee_schedule, gold_multiplier)
        g_paid = min(gold_state.balance, float(sell_g))
        gold_state.balance = max(0.0, gold_state.balance - g_paid)
        total_gold_spent += g_paid
        rev_basket = rev_ex / float(panel.basket_index[exec_idx])
        reserve_basket += rev_basket
        real_roi = (rev_basket - pos.entry_cost_basket) / max(pos.entry_cost_basket, 1e-9)
        trade_real_rois.append(real_roi)
        if reason == "stop_loss":
            stop_losses += 1
        elif reason == "cusum_break":
            cusum_breaks += 1
        elif reason == "time_stop":
            time_stops += 1

    # Walk forward hour by hour starting after initial 168h cointegration warm-up
    rescan_interval = 168  # Weekly rolling cointegration refresh
    for t in range(169, n_t - delay_hours):
        obs = t - 1
        exec_idx = t + delay_hours
        gold_state.balance += hourly_gold_income

        # Weekly causal pair pool refresh
        if (t - 169) % rescan_interval == 0:
            new_pairs = _discover_cointegrated_pairs(panel, obs)
            new_map = {p.pair_key: p for p in new_pairs}
            # Preserve existing Kalman/CUSUM state for continuing pairs
            for pk, pstate in list(active_pairs.items()):
                if pk in new_map:
                    new_map[pk] = pstate
            active_pairs = new_map

        total_eq_basket = mark_total_basket(obs)
        total_eq_ex = total_eq_basket * float(panel.basket_index[obs])
        div_px = _divine_price_at(panel, obs)
        regime, lam_ex_per_gold = controller.update(gold_state.free_gold, 25_000.0, div_px)

        scale_eop = season_end_scale_factor(t, n_t, shrink_days=hard_cfg.season_end_shrink_days) if use_hard_risk else 1.0

        # 1. Update pair states & check exits on open positions
        pair_z_map: dict[str, tuple[float, float, bool]] = {}  # pair_key -> (spread_err, z_score, cusum_broken)
        for pk, pstate in active_pairs.items():
            la = log_prices[obs, pstate.a_idx]
            lb = log_prices[obs, pstate.b_idx]
            if not (math.isfinite(la) and math.isfinite(lb)):
                continue

            is_anom = bool(anomaly_mask[obs, pstate.a_idx] or anomaly_mask[obs, pstate.b_idx]) if use_hard_risk else False
            if use_kalman:
                innov, innov_std = pstate.kalman.predict_and_update(float(la), float(lb), freeze_update=is_anom)
                spread_err = innov
                sigma_now = max(innov_std, pstate.coint.residual_std * 0.5, 1e-4)
            else:
                spread_err = float(la) - (pstate.coint.alpha + pstate.coint.beta * float(lb))
                sigma_now = max(pstate.coint.residual_std, 1e-4)

            z_now = spread_err / sigma_now
            broken = False
            if use_hard_risk:
                broken = pstate.cusum.update(z_now)
                if broken:
                    pstate.cooldown_until = t + hard_cfg.cusum_break_cooldown_hours
                    pstate.cusum.reset()
            pair_z_map[pk] = (spread_err, z_now, broken)

        for pos_key in list(open_positions.keys()):
            pos = open_positions[pos_key]
            held_h = t - pos.entry_idx
            pk = pos.pair_key or ""
            p_info = pair_z_map.get(pk)

            # End-of-season mandatory unwind
            if use_hard_risk and scale_eop <= 0.0:
                close_position(pos, exec_idx, "time_stop")
                del open_positions[pos_key]
                continue

            # CUSUM structural break circuit breaker (#23/#24 Gate 3)
            if p_info is not None and p_info[2] and use_hard_risk:
                close_position(pos, exec_idx, "cusum_break")
                del open_positions[pos_key]
                continue

            # Time stop (#24 Gate 4)
            if held_h >= pos.max_hold_hours:
                close_position(pos, exec_idx, "time_stop")
                del open_positions[pos_key]
                continue

            if p_info is not None:
                spread_err, z_now, _ = p_info
                # Frozen-scale stop loss (#24 Gate 2): check deviation using entry-frozen sigma_0
                frozen_z = spread_err / max(pos.entry_sigma, 1e-4)
                # Position bought Leg A when spread was negative (undervalued A), or Leg B when spread positive
                is_long_a = pos.key.endswith(":A")
                adverse_z = -frozen_z if is_long_a else frozen_z
                favorable_reverted = (z_now >= -0.25) if is_long_a else (z_now <= 0.25)

                if use_hard_risk and adverse_z >= hard_cfg.frozen_spread_stop_z:
                    close_position(pos, exec_idx, "stop_loss")
                    del open_positions[pos_key]
                    continue
                if favorable_reverted:
                    close_position(pos, exec_idx, "mean_reverted")
                    del open_positions[pos_key]
                    continue

        # 2. Evaluate new non-negative entries (strictly using B_{t-1}, filled at B_{t+1})
        if scale_eop > 0.0 and len(open_positions) < 4 and not hard_cfg.rule_change_halt:
            for pk, pstate in active_pairs.items():
                if len(open_positions) >= 4:
                    break
                if use_hard_risk and t < pstate.cooldown_until:
                    continue
                p_info = pair_z_map.get(pk)
                if p_info is None:
                    continue
                spread_err, z_now, broken = p_info
                if broken:
                    continue

                # Determine undervalued leg (non-negative long-only!)
                if z_now <= -1.8:
                    target_idx = pstate.a_idx
                    pos_key = f"{pk}:A"
                elif z_now >= 1.8:
                    target_idx = pstate.b_idx
                    pos_key = f"{pk}:B"
                else:
                    continue

                if pos_key in open_positions:
                    continue

                # Method #22 black-swan anomaly gate
                if use_hard_risk and (anomaly_mask[obs, pstate.a_idx] or anomaly_mask[obs, pstate.b_idx]):
                    anomaly_skips += 1
                    continue

                p_obs = panel.prices[obs, target_idx]
                v_obs = float(panel.vol_ex[obs, target_idx]) if math.isfinite(panel.vol_ex[obs, target_idx]) else 0.0
                if not (math.isfinite(p_obs) and p_obs > 0) or v_obs < hard_cfg.min_hourly_vol_ex:
                    continue

                # Position sizing (#24 stress-inverted sizing scaled by season-end shrink)
                if use_hard_risk:
                    recent_r = log_rets[max(1, obs - 168) : obs + 1, target_idx]
                    max_notional = stress_inverted_max_notional_ex(total_eq_ex, recent_r, hard_cfg, base_max_fraction=0.08)
                    max_notional *= scale_eop
                else:
                    max_notional = total_eq_ex * 0.08

                liquid_ex = reserve_basket * float(panel.basket_index[obs])
                notional_ex = min(max_notional, liquid_ex * 0.5, v_obs * 0.08)
                qty = int(math.floor(notional_ex / float(p_obs)))
                if qty < 1:
                    continue
                actual_notional = qty * float(p_obs)

                # Estimate gold cost (buy leg + expected optimal exit leg)
                buy_g_est = fee_schedule.leg_gold_cost(
                    pay_asset_id="exalted",
                    pay_qty=actual_notional,
                    pay_category="currency",
                    pay_price_ex=1.0,
                    receive_asset_id=panel.asset_ids[target_idx],
                    receive_qty=qty,
                    receive_category=panel.asset_categories[target_idx],
                    receive_price_ex=float(p_obs),
                    multiplier=gold_multiplier,
                )
                _, _, sell_g_est = choose_optimal_settlement(panel, obs, actual_notional, fee_schedule, gold_multiplier)
                total_g_est = float(buy_g_est + sell_g_est)
                if gold_state.free_gold < total_g_est * 1.15:
                    continue

                # Method #8: OU half-life blind-zone decay gate
                hl = pstate.coint.half_life_hours
                hold_h = min(hard_cfg.max_hold_hours_cap, max(8, int(round(hl * hard_cfg.time_stop_half_life_mult))))
                slip_est = _slippage_frac(risk_cfg, float(panel.hourly_vol[obs, target_idx]), actual_notional, v_obs)
                shadow_gold_frac = (lam_ex_per_gold * total_g_est) / max(actual_notional, 1e-6)
                if use_ou_filter:
                    # Total blind zone d = delay_hours + 1 (from B_{t-1} close to B_{t+delay} fill)
                    exp_conv = ou_expected_convergence(abs(spread_err), delay_hours + 1.0, float(hold_h), hl)
                    required_edge = 2.0 * slip_est + shadow_gold_frac + 0.025
                    if exp_conv < required_edge:
                        ou_filter_skips += 1
                        continue
                elif regime == GoldRegime.TIGHT and shadow_gold_frac > 0.05:
                    continue

                # Execute buy strictly at B_{t+delay} (exec_idx)
                p_exec = panel.prices[exec_idx, target_idx]
                if not (math.isfinite(p_exec) and p_exec > 0):
                    continue
                v_exec = float(panel.vol_ex[exec_idx, target_idx]) if math.isfinite(panel.vol_ex[exec_idx, target_idx]) else 0.0
                slip_exec = _slippage_frac(risk_cfg, float(panel.hourly_vol[exec_idx, target_idx]), qty * float(p_exec), v_exec)
                cost_ex = qty * float(p_exec) * (1.0 + slip_exec)
                cost_basket = cost_ex / float(panel.basket_index[exec_idx])
                if cost_basket > reserve_basket or gold_state.balance < buy_g_est:
                    continue

                reserve_basket -= cost_basket
                gold_state.balance = max(0.0, gold_state.balance - buy_g_est)
                total_gold_spent += buy_g_est

                open_positions[pos_key] = OpenLongPosition(
                    key=pos_key,
                    strategy="pairs",
                    asset_idx=target_idx,
                    asset_id=panel.asset_ids[target_idx],
                    qty=qty,
                    entry_idx=exec_idx,
                    entry_cost_basket=cost_basket,
                    entry_price_ex=float(p_exec),
                    entry_sigma=max(pstate.coint.residual_std, 1e-4),
                    entry_z=z_now,
                    half_life_hours=hl,
                    max_hold_hours=hold_h,
                    pair_key=pk,
                )

        equity_curve.append(mark_total_basket(exec_idx))

    # Liquidate any remaining positions at end of league
    for pos in list(open_positions.values()):
        close_position(pos, n_t - 1, "time_stop")
    open_positions.clear()

    final_basket = reserve_basket
    real_roi = (final_basket - init_basket) / max(init_basket, 1e-9)
    sharpe, max_dd, calmar = _annualized_sharpe_and_dd(equity_curve)
    rois = np.array(trade_real_rois, dtype=np.float64) if trade_real_rois else np.array([], dtype=np.float64)
    wins = int(np.sum(rois > 0)) if rois.size > 0 else 0
    gain_100k = ((final_basket - init_basket) / (total_gold_spent / 100_000.0)) if total_gold_spent > 0 else 0.0

    return Stage2RunSummary(
        league=panel.league,
        slug=panel.slug,
        variant=variant,
        gold_scenario=gold_scenario,
        trades_executed=len(trade_real_rois),
        stop_losses=stop_losses,
        cusum_breaks=cusum_breaks,
        time_stops=time_stops,
        anomaly_skips=anomaly_skips,
        ou_filter_skips=ou_filter_skips,
        initial_basket_units=round(init_basket, 2),
        final_basket_units=round(final_basket, 2),
        real_basket_roi=round(real_roi, 4),
        real_sharpe_hourly_ann=round(sharpe, 3),
        real_calmar=round(calmar, 3),
        total_gold_spent=int(round(total_gold_spent)),
        real_basket_gain_per_100k_gold=round(gain_100k, 3),
        win_rate=round(wins / len(trade_real_rois), 4) if trade_real_rois else 0.0,
        mean_trade_real_roi=round(float(np.mean(rois)), 4) if rois.size > 0 else 0.0,
        median_trade_real_roi=round(float(np.median(rois)), 4) if rois.size > 0 else 0.0,
        p10_trade_real_roi=round(float(np.percentile(rois, 10)), 4) if rois.size > 0 else 0.0,
        max_drawdown_real=round(max_dd, 4),
    )


def run_xs_reversion_strategy(
    panel: LeagueMarketPanel,
    fee_schedule: GoldFeeSchedule,
    risk_cfg: dict[str, Any],
    *,
    variant: str,
    gold_scenario: str,
    use_hard_risk: bool = True,
    anomaly_mask: np.ndarray | None = None,
    initial_capital_ex: float = 1000.0,
    initial_gold: float = 150_000.0,
    hourly_gold_income: float = 50_000.0 / 24.0,
    delay_hours: int = 1,
    gold_multiplier: float = 1.0,
    hold_hours: int = 24,
    rebalance_stride: int = 6,
) -> Stage2RunSummary:
    """Run Method #6 cross-sectional factor-residual reversion (non-negative inventory rotation)."""
    n_t, n_a = panel.prices.shape
    init_basket = initial_capital_ex / float(panel.basket_index[0])
    reserve_basket = init_basket

    sched_cfg = GoldSchedulerConfig()
    gold_state = GoldState(balance=initial_gold, buffer=min(sched_cfg.buffer_gold, initial_gold * 0.05))
    controller = GoldRegimeController(sched_cfg, initial_gold)
    hard_cfg = HardRiskConfig()

    if anomaly_mask is None:
        anomaly_mask, _ = compute_hourly_tod_mad_anomalies(panel.prices, panel.vol_ex, panel.hours)

    with np.errstate(divide="ignore", invalid="ignore"):
        log_prices = np.where(panel.prices > 0, np.log(panel.prices), np.nan)
    log_rets_1h = np.full_like(log_prices, np.nan)
    log_rets_1h[1:] = log_prices[1:] - log_prices[:-1]

    # Pre-group asset indices by category for fast cross-sectional factor demeaning
    cat_groups: dict[str, np.ndarray] = {}
    for cat in sorted(set(panel.asset_categories)):
        idxs = [i for i, c in enumerate(panel.asset_categories) if c == cat and panel.asset_ids[i] != "exalted"]
        if len(idxs) >= 4:
            cat_groups[cat] = np.array(idxs, dtype=np.int64)

    open_positions: dict[int, OpenLongPosition] = {}
    trade_real_rois: list[float] = []
    equity_curve: list[float] = [init_basket]
    total_gold_spent = 0.0
    stop_losses = 0
    time_stops = 0
    anomaly_skips = 0

    def mark_total_basket(idx: int) -> float:
        inv_ex = 0.0
        for pos in open_positions.values():
            p = panel.prices[idx, pos.asset_idx]
            if math.isfinite(p) and p > 0:
                inv_ex += pos.qty * float(p)
        return reserve_basket + inv_ex / float(panel.basket_index[idx])

    def close_pos(pos: OpenLongPosition, exec_idx: int, reason: str) -> None:
        nonlocal reserve_basket, total_gold_spent, stop_losses, time_stops
        p_sell = panel.prices[exec_idx, pos.asset_idx]
        if not (math.isfinite(p_sell) and p_sell > 0):
            p_sell = pos.entry_price_ex
        v_e = float(panel.vol_ex[exec_idx, pos.asset_idx]) if math.isfinite(panel.vol_ex[exec_idx, pos.asset_idx]) else 0.0
        slip = _slippage_frac(risk_cfg, float(panel.hourly_vol[exec_idx, pos.asset_idx]), pos.qty * float(p_sell), v_e)
        rev_ex = pos.qty * float(p_sell) * (1.0 - slip)
        _, _, sell_g = choose_optimal_settlement(panel, exec_idx, rev_ex, fee_schedule, gold_multiplier)
        g_paid = min(gold_state.balance, float(sell_g))
        gold_state.balance = max(0.0, gold_state.balance - g_paid)
        total_gold_spent += g_paid
        rev_basket = rev_ex / float(panel.basket_index[exec_idx])
        reserve_basket += rev_basket
        trade_real_rois.append((rev_basket - pos.entry_cost_basket) / max(pos.entry_cost_basket, 1e-9))
        if reason == "stop_loss":
            stop_losses += 1
        elif reason == "time_stop":
            time_stops += 1

    lookback = 72  # 3-day cross-sectional return horizon
    for t in range(lookback + 2, n_t - delay_hours):
        obs = t - 1
        exec_idx = t + delay_hours
        gold_state.balance += hourly_gold_income

        scale_eop = season_end_scale_factor(t, n_t, shrink_days=hard_cfg.season_end_shrink_days) if use_hard_risk else 1.0

        # Check exits on open positions
        for a_idx in list(open_positions.keys()):
            pos = open_positions[a_idx]
            held_h = t - pos.entry_idx
            p_obs = panel.prices[obs, a_idx]
            cur_basket_val = (pos.qty * float(p_obs)) / float(panel.basket_index[obs]) if (math.isfinite(p_obs) and p_obs > 0) else pos.entry_cost_basket
            unrealized_roi = (cur_basket_val - pos.entry_cost_basket) / max(pos.entry_cost_basket, 1e-9)

            if use_hard_risk and scale_eop <= 0.0:
                close_pos(pos, exec_idx, "time_stop")
                del open_positions[a_idx]
            elif use_hard_risk and unrealized_roi <= -max(0.10, 2.5 * pos.entry_sigma):
                close_pos(pos, exec_idx, "stop_loss")
                del open_positions[a_idx]
            elif held_h >= pos.max_hold_hours or unrealized_roi >= 0.08:
                close_pos(pos, exec_idx, "time_stop" if held_h >= pos.max_hold_hours else "take_profit")
                del open_positions[a_idx]

        # Rebalance every rebalance_stride hours using strictly B_{t-1} cross-section
        if (t - lookback - 2) % rebalance_stride == 0 and scale_eop > 0.0 and len(open_positions) < 4:
            ret_72 = log_prices[obs] - log_prices[obs - lookback]
            ret_24 = log_prices[obs] - log_prices[obs - 24]
            p_now = panel.prices[obs]
            v_now = panel.vol_ex[obs]

            valid_all = np.isfinite(ret_72) & np.isfinite(ret_24) & np.isfinite(p_now) & (p_now >= 2.0) & np.isfinite(v_now) & (v_now >= 400.0)
            if int(np.sum(valid_all)) >= 20:
                # Broad market factor = cross-sectional median return
                mkt_72 = float(np.median(ret_72[valid_all]))
                mkt_24 = float(np.median(ret_24[valid_all]))

                total_eq_basket = mark_total_basket(obs)
                total_eq_ex = total_eq_basket * float(panel.basket_index[obs])
                div_px = _divine_price_at(panel, obs)
                _, lam_ex_per_gold = controller.update(gold_state.free_gold, 25_000.0, div_px)

                candidates: list[tuple[float, int, float, float]] = []  # (score, a_idx, expected_rev_edge, resid_std)
                for cat, grp in cat_groups.items():
                    g_valid = grp[valid_all[grp]]
                    if g_valid.size < 4:
                        continue
                    cat_72 = float(np.median(ret_72[g_valid]))
                    cat_24 = float(np.median(ret_24[g_valid]))
                    # Residual after removing market & category factors
                    resid = 0.6 * (ret_72[g_valid] - cat_72) + 0.4 * (ret_24[g_valid] - cat_24)
                    # Also penalize assets whose category itself is collapsing vs market
                    cat_rel_mkt = cat_72 - mkt_72
                    if use_hard_risk and cat_rel_mkt < -0.25:
                        continue
                    r_med = float(np.median(resid))
                    r_mad = max(1.4826 * float(np.median(np.abs(resid - r_med))), 0.04)

                    for pos_i, a_idx in enumerate(g_valid):
                        a_int = int(a_idx)
                        if a_int in open_positions:
                            continue
                        z = (float(resid[pos_i]) - r_med) / r_mad
                        # Oversold cross-sectional residual (but exclude extreme crash outliers < -6 MAD)
                        if not (-6.0 <= z <= -1.75):
                            continue
                        if use_hard_risk and anomaly_mask[obs, a_int]:
                            anomaly_skips += 1
                            continue
                        # Expected partial reversion = 35% of residual magnitude
                        exp_edge = abs(float(resid[pos_i])) * 0.35
                        candidates.append((exp_edge, a_int, exp_edge, r_mad))

                candidates.sort(key=lambda x: (-x[0], x[1]))
                for _, a_int, exp_edge, r_mad in candidates:
                    if len(open_positions) >= 4:
                        break
                    p_obs = float(panel.prices[obs, a_int])
                    v_obs = float(panel.vol_ex[obs, a_int])
                    if use_hard_risk:
                        recent_r = log_rets_1h[max(1, obs - 168) : obs + 1, a_int]
                        max_notional = stress_inverted_max_notional_ex(total_eq_ex, recent_r, hard_cfg, base_max_fraction=0.07) * scale_eop
                    else:
                        max_notional = total_eq_ex * 0.07
                    liquid_ex = reserve_basket * float(panel.basket_index[obs])
                    notional_ex = min(max_notional, liquid_ex * 0.5, v_obs * 0.08)
                    qty = int(math.floor(notional_ex / p_obs))
                    if qty < 1:
                        continue
                    actual_notional = qty * p_obs

                    buy_g = fee_schedule.leg_gold_cost(
                        pay_asset_id="exalted",
                        pay_qty=actual_notional,
                        pay_category="currency",
                        pay_price_ex=1.0,
                        receive_asset_id=panel.asset_ids[a_int],
                        receive_qty=qty,
                        receive_category=panel.asset_categories[a_int],
                        receive_price_ex=p_obs,
                        multiplier=gold_multiplier,
                    )
                    _, _, sell_g = choose_optimal_settlement(panel, obs, actual_notional, fee_schedule, gold_multiplier)
                    total_g = float(buy_g + sell_g)
                    if gold_state.free_gold < total_g * 1.15:
                        continue

                    slip_est = _slippage_frac(risk_cfg, float(panel.hourly_vol[obs, a_int]), actual_notional, v_obs)
                    gold_drag = (lam_ex_per_gold * total_g) / max(actual_notional, 1e-6)
                    # Turnover threshold: expected reversion must clear round-trip slippage + gold shadow cost + 2%
                    if exp_edge < (2.0 * slip_est + gold_drag + 0.02):
                        continue

                    # Execute buy at B_{t+1}
                    p_exec = panel.prices[exec_idx, a_int]
                    if not (math.isfinite(p_exec) and p_exec > 0):
                        continue
                    v_exec = float(panel.vol_ex[exec_idx, a_int]) if math.isfinite(panel.vol_ex[exec_idx, a_int]) else 0.0
                    slip_exec = _slippage_frac(risk_cfg, float(panel.hourly_vol[exec_idx, a_int]), qty * float(p_exec), v_exec)
                    cost_ex = qty * float(p_exec) * (1.0 + slip_exec)
                    cost_basket = cost_ex / float(panel.basket_index[exec_idx])
                    if cost_basket > reserve_basket or gold_state.balance < buy_g:
                        continue

                    reserve_basket -= cost_basket
                    gold_state.balance = max(0.0, gold_state.balance - buy_g)
                    total_gold_spent += buy_g

                    open_positions[a_int] = OpenLongPosition(
                        key=f"xs:{panel.asset_ids[a_int]}",
                        strategy="xs_reversion",
                        asset_idx=a_int,
                        asset_id=panel.asset_ids[a_int],
                        qty=qty,
                        entry_idx=exec_idx,
                        entry_cost_basket=cost_basket,
                        entry_price_ex=float(p_exec),
                        entry_sigma=r_mad,
                        entry_z=-1.75,
                        half_life_hours=float(hold_hours),
                        max_hold_hours=hold_hours,
                    )

        equity_curve.append(mark_total_basket(exec_idx))

    for pos in list(open_positions.values()):
        close_pos(pos, n_t - 1, "time_stop")
    open_positions.clear()

    final_basket = reserve_basket
    real_roi = (final_basket - init_basket) / max(init_basket, 1e-9)
    sharpe, max_dd, calmar = _annualized_sharpe_and_dd(equity_curve)
    rois = np.array(trade_real_rois, dtype=np.float64) if trade_real_rois else np.array([], dtype=np.float64)
    wins = int(np.sum(rois > 0)) if rois.size > 0 else 0
    gain_100k = ((final_basket - init_basket) / (total_gold_spent / 100_000.0)) if total_gold_spent > 0 else 0.0

    return Stage2RunSummary(
        league=panel.league,
        slug=panel.slug,
        variant=variant,
        gold_scenario=gold_scenario,
        trades_executed=len(trade_real_rois),
        stop_losses=stop_losses,
        cusum_breaks=0,
        time_stops=time_stops,
        anomaly_skips=anomaly_skips,
        ou_filter_skips=0,
        initial_basket_units=round(init_basket, 2),
        final_basket_units=round(final_basket, 2),
        real_basket_roi=round(real_roi, 4),
        real_sharpe_hourly_ann=round(sharpe, 3),
        real_calmar=round(calmar, 3),
        total_gold_spent=int(round(total_gold_spent)),
        real_basket_gain_per_100k_gold=round(gain_100k, 3),
        win_rate=round(wins / len(trade_real_rois), 4) if trade_real_rois else 0.0,
        mean_trade_real_roi=round(float(np.mean(rois)), 4) if rois.size > 0 else 0.0,
        median_trade_real_roi=round(float(np.median(rois)), 4) if rois.size > 0 else 0.0,
        p10_trade_real_roi=round(float(np.percentile(rois, 10)), 4) if rois.size > 0 else 0.0,
        max_drawdown_real=round(max_dd, 4),
    )


def run_stage1_champion_as_stage2(
    panel: LeagueMarketPanel,
    recipes: list[ResolvedRecipe],
    fee_schedule: GoldFeeSchedule,
    risk_cfg: dict[str, Any],
    *,
    gold_scenario: str,
    initial_capital_ex: float = 1000.0,
    initial_gold: float = 150_000.0,
    hourly_gold_income: float = 50_000.0 / 24.0,
) -> Stage2RunSummary:
    """Wrap Stage 1 champion S1b in Stage2RunSummary for apples-to-apples side-by-side comparison."""
    s1b = run_stage1_variant(
        panel,
        recipes,
        fee_schedule,
        risk_cfg,
        variant="S1b_plus_gold_scheduler_17_18_19",
        gold_scenario=gold_scenario,
        initial_capital_ex=initial_capital_ex,
        initial_gold=initial_gold,
        hourly_gold_income=hourly_gold_income,
    )
    calmar = (s1b.real_basket_roi / max(s1b.max_drawdown_real, 0.01)) if s1b.max_drawdown_real > 0 else s1b.real_basket_roi * 100.0
    return Stage2RunSummary(
        league=s1b.league,
        slug=s1b.slug,
        variant="S1b_champion_recipe_ref",
        gold_scenario=gold_scenario,
        trades_executed=s1b.trades_executed,
        stop_losses=0,
        cusum_breaks=0,
        time_stops=0,
        anomaly_skips=0,
        ou_filter_skips=0,
        initial_basket_units=s1b.initial_basket_units,
        final_basket_units=s1b.final_basket_units,
        real_basket_roi=s1b.real_basket_roi,
        real_sharpe_hourly_ann=0.0,
        real_calmar=round(calmar, 3),
        total_gold_spent=s1b.total_gold_spent,
        real_basket_gain_per_100k_gold=s1b.real_basket_gain_per_100k_gold,
        win_rate=s1b.win_rate,
        mean_trade_real_roi=s1b.mean_trade_roi,
        median_trade_real_roi=0.0,
        p10_trade_real_roi=0.0,
        max_drawdown_real=s1b.max_drawdown_real,
    )
