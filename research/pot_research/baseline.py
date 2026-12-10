"""Baseline strategy generators mirroring existing POT src/lib logic (strictly causal B_{t-1} observation)."""

from __future__ import annotations

import math
from typing import Any

import numpy as np

from pot_research.gold_fees import legacy_wear_total_ex
from pot_research.recipes import ResolvedRecipe
from pot_research.simulator import LeagueMarketPanel, TradeDecision


def _liquidity_score_proxy(vol_ex: float) -> float:
    if not math.isfinite(vol_ex) or vol_ex <= 0:
        return 10.0
    return min(95.0, max(10.0, 20.0 + math.log10(vol_ex + 1.0) * 18.0))


def generate_recipe_baseline_decisions(
    panel: LeagueMarketPanel,
    recipes: list[ResolvedRecipe],
    risk_cfg: dict[str, Any],
    *,
    min_legacy_net_roi: float = 0.05,
    min_liquidity_score: float = 15.0,
    max_trades_per_hour: int = 3,
    max_capital_per_trade_ex: float = 100.0,
    exclude_misclassified_probabilistic: bool = False,
) -> list[TradeDecision]:
    """Generate hourly recipe trade decisions using existing POT wear.ts ranking on strictly visible B_{t-1}."""
    n_t = len(panel.hours)
    max_part = float(risk_cfg["slippage_model"]["max_hourly_volume_participation"])

    # Pre-resolve recipe indices on this league panel
    indexed_recipes: list[tuple[ResolvedRecipe, int, int]] = []
    for rec in recipes:
        if exclude_misclassified_probabilistic and rec.verified == "legacy_probabilistic_misclassified":
            continue
        in_i = panel.asset_index.get(rec.input_asset_id)
        out_i = panel.asset_index.get(rec.output_asset_id)
        if in_i is not None and out_i is not None:
            indexed_recipes.append((rec, in_i, out_i))

    if not indexed_recipes:
        return []

    decisions: list[TradeDecision] = []
    for t in range(1, n_t - 1):
        obs = t - 1
        candidates: list[tuple[float, TradeDecision]] = []

        for rec, in_i, out_i in indexed_recipes:
            p_in = panel.prices[obs, in_i]
            p_out = panel.prices[obs, out_i]
            if not (math.isfinite(p_in) and math.isfinite(p_out) and p_in > 0 and p_out > 0):
                continue

            v_in = panel.vol_ex[obs, in_i]
            v_out = panel.vol_ex[obs, out_i]
            liq_in = _liquidity_score_proxy(v_in)
            liq_out = _liquidity_score_proxy(v_out)
            liq = min(liq_in, liq_out)
            if liq < min_liquidity_score:
                continue

            unit_cap_ex = rec.input_qty * p_in
            unit_rev_ex = rec.output_qty * p_out
            gross_roi = (unit_rev_ex - unit_cap_ex) / unit_cap_ex
            if gross_roi <= 0 or gross_roi > 3.0:
                continue

            # Size conservatively up to max_capital_per_trade_ex and hourly volume cap
            bottleneck_vol = min(v_in, v_out) if (math.isfinite(v_in) and math.isfinite(v_out) and v_in > 0 and v_out > 0) else unit_cap_ex
            max_notional = min(max_capital_per_trade_ex, max(unit_cap_ex, bottleneck_vol * max_part))
            batches = max(1, int(math.floor(max_notional / unit_cap_ex)))
            cap_ex = unit_cap_ex * batches
            rev_ex = unit_rev_ex * batches
            hvol = float(panel.hourly_vol[obs, out_i])

            legacy_wear_ex, legacy_gold = legacy_wear_total_ex(
                capital_ex=cap_ex,
                trade_value_ex=max(cap_ex, rev_ex),
                steps=4,
                freshness_minutes=60.0,
                source_disagreement=0.0,
                volatility=hvol,
                liquidity_score=liq,
                risk_multiplier=0.5,
            )
            legacy_net_roi = (rev_ex - cap_ex - legacy_wear_ex) / cap_ex
            if legacy_net_roi < min_legacy_net_roi:
                continue

            dec = TradeDecision(
                strategy_id=rec.id,
                kind="recipe",
                decision_idx=t,
                obs_idx=obs,
                input_asset_id=rec.input_asset_id,
                input_qty=rec.input_qty * batches,
                output_asset_id=rec.output_asset_id,
                output_qty=rec.output_qty * batches,
                hold_hours=0,
                expected_gross_roi_obs=gross_roi,
                legacy_predicted_gold=legacy_gold,
                recipe_unit_input_qty=rec.input_qty,
                recipe_unit_output_qty=rec.output_qty,
            )
            candidates.append((legacy_net_roi, dec))

        if candidates:
            candidates.sort(key=lambda pair: (-pair[0], pair[1].strategy_id))
            for _, dec in candidates[:max_trades_per_hour]:
                decisions.append(dec)

    return decisions


def generate_quant_long_only_baseline_decisions(
    panel: LeagueMarketPanel,
    risk_cfg: dict[str, Any],
    *,
    lookback_hours: int = 168,
    hold_hours: int = 24,
    max_trades_per_hour: int = 2,
    trade_notional_ex: float = 80.0,
    min_hourly_vol_ex: float = 300.0,
    rebalance_stride_hours: int = 6,
) -> list[TradeDecision]:
    """Mirror POT src/lib/quant/signals.ts (causal regime + trend/mean-reversion), strictly LONG-ONLY (no shorting)."""
    n_t, n_a = panel.prices.shape
    decisions: list[TradeDecision] = []
    if n_t <= lookback_hours + hold_hours + 3:
        return decisions

    for t in range(lookback_hours + 1, n_t - hold_hours - 2, rebalance_stride_hours):
        obs = t - 1
        win_start = obs - lookback_hours
        p_now = panel.prices[obs]
        p_start = panel.prices[win_start]
        p_recent = panel.prices[max(0, obs - 6)]
        v_now = panel.vol_ex[obs]

        valid = (
            np.isfinite(p_now)
            & np.isfinite(p_start)
            & np.isfinite(p_recent)
            & (p_now > 0)
            & (p_start > 0)
            & (p_recent > 0)
            & np.isfinite(v_now)
            & (v_now >= min_hourly_vol_ex)
        )
        valid_idxs = np.flatnonzero(valid)
        if valid_idxs.size < 20:
            continue

        full_mom = (p_now[valid_idxs] - p_start[valid_idxs]) / p_start[valid_idxs]
        recent_mom = (p_now[valid_idxs] - p_recent[valid_idxs]) / p_recent[valid_idxs]

        # Mirror detectMarketRegime() from src/lib/quant/signals.ts
        breadth_up = float(np.mean(full_mom > 0.02))
        breadth_down = float(np.mean(full_mom < -0.02))
        med_mom = float(np.median(full_mom))
        med_recent = float(np.median(recent_mom))

        if breadth_up >= 0.62 and med_mom >= 0.12 and med_recent >= 0.06:
            regime = "expansion"
        elif breadth_down >= 0.50 and med_mom <= -0.03:
            regime = "contraction"
        else:
            regime = "mean_reverting"

        candidates: list[tuple[float, TradeDecision]] = []
        window_slice = panel.prices[win_start : obs + 1]

        for pos, a_idx in enumerate(valid_idxs):
            aid = panel.asset_ids[a_idx]
            if aid == "exalted":
                continue
            series = window_slice[:, a_idx]
            finite = series[np.isfinite(series) & (series > 0)]
            if finite.size < 24:
                continue

            cur = float(finite[-1])
            mean = float(np.mean(finite))
            std = float(np.std(finite))
            mom = float(full_mom[pos])
            short_avg = float(np.mean(finite[-6:]))
            prior_short = float(np.mean(finite[-12:-6])) if finite.size >= 12 else mean
            ma_spread = (short_avg - mean) / max(mean, 1e-9)
            z_score = (cur - mean) / std if std > 1e-12 else 0.0
            pct_rank = float(np.mean(finite[:-1] < cur))

            signal_score: float | None = None
            family = ""
            if regime == "expansion":
                # Trend continuation in expansion regime
                if mom > 0.12 and ma_spread > 0.03 and short_avg > prior_short:
                    signal_score = 50.0 + mom * 180.0 + ma_spread * 120.0
                    family = "legacy_quant_trend"
            else:
                # Oversold mean reversion in mean_reverting / contraction regime
                if z_score < -1.15 or pct_rank <= 0.20:
                    signal_score = 50.0 - z_score * 18.0 + (0.35 - pct_rank) * 40.0
                    family = "legacy_quant_mean_rev"

            if signal_score is None:
                continue

            qty = max(1, int(math.floor(trade_notional_ex / cur)))
            notional = qty * cur
            _, legacy_gold = legacy_wear_total_ex(
                capital_ex=notional,
                trade_value_ex=notional,
                steps=2,
            )
            dec = TradeDecision(
                strategy_id=f"{family}:{aid}",
                kind="long_hold",
                decision_idx=t,
                obs_idx=obs,
                input_asset_id=aid,
                input_qty=qty,
                output_asset_id=aid,
                output_qty=qty,
                hold_hours=hold_hours,
                expected_gross_roi_obs=0.0,
                legacy_predicted_gold=legacy_gold,
            )
            candidates.append((signal_score, dec))

        if candidates:
            candidates.sort(key=lambda pair: (-pair[0], pair[1].strategy_id))
            for _, dec in candidates[:max_trades_per_hour]:
                decisions.append(dec)

    return decisions
