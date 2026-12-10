"""Stage 0 Unified Referee: Method #25 (1h/2h/3h lag decay), #26 (multi-branch path simulator), #27 (season walk-forward)."""

from __future__ import annotations

import json
import math
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np
import polars as pl

from pot_research.gold_fees import GoldFeeSchedule, legacy_wear_gold_cost
from pot_research.recipes import ResolvedRecipe


@dataclass
class LeagueMarketPanel:
    league: str
    slug: str
    hours: list[Any]  # UTC datetimes
    asset_ids: list[str]
    asset_names: list[str]
    asset_categories: list[str]
    asset_index: dict[str, int]
    prices: np.ndarray  # [T, A] float64, NaN where missing
    quantities: np.ndarray  # [T, A] float64, NaN where missing
    vol_ex: np.ndarray  # [T, A] float64
    hourly_vol: np.ndarray  # [T, A] causal 24h rolling log-return std
    basket_index: np.ndarray  # [T] consumption basket price in Ex (normalized so basket_index[t0] == 1.0)
    assets_records: list[dict[str, Any]]

    @classmethod
    def from_parquet_dir(
        cls,
        league_dir: str | Path,
        risk_cfg: dict[str, Any],
    ) -> "LeagueMarketPanel":
        league_path = Path(league_dir)
        df_m = pl.read_parquet(league_path / "market_hourly.parquet")
        df_a = pl.read_parquet(league_path / "assets_dim.parquet")

        if df_m.height == 0:
            raise ValueError(f"Empty market_hourly.parquet in {league_path}")

        league = str(df_m["league"][0])
        slug = str(df_m["slug"][0])

        hours = df_m.select("snapshot_hour").unique().sort("snapshot_hour")["snapshot_hour"].to_list()
        hour_to_idx = {h: i for i, h in enumerate(hours)}

        assets_records = df_a.to_dicts()
        # Keep only assets that actually appear in market_hourly, sorted deterministically
        present_ids = set(df_m["asset_id"].unique().to_list())
        filtered_assets = sorted(
            [a for a in assets_records if a["asset_id"] in present_ids],
            key=lambda a: a["asset_id"],
        )
        asset_ids = [str(a["asset_id"]) for a in filtered_assets]
        asset_names = [str(a["asset_name"]) for a in filtered_assets]
        asset_categories = [str(a["category"]) for a in filtered_assets]
        asset_index = {aid: i for i, aid in enumerate(asset_ids)}

        n_t = len(hours)
        n_a = len(asset_ids)
        prices = np.full((n_t, n_a), np.nan, dtype=np.float64)
        quantities = np.full((n_t, n_a), np.nan, dtype=np.float64)

        t_idx_arr = np.fromiter((hour_to_idx[h] for h in df_m["snapshot_hour"].to_list()), dtype=np.int64, count=df_m.height)
        a_idx_arr = np.fromiter((asset_index[a] for a in df_m["asset_id"].to_list()), dtype=np.int64, count=df_m.height)
        p_arr = df_m["price_ex"].to_numpy()
        q_arr = df_m["quantity"].fill_null(np.nan).to_numpy()

        prices[t_idx_arr, a_idx_arr] = p_arr
        quantities[t_idx_arr, a_idx_arr] = q_arr

        # Ensure Exalted Orb itself is always priced at 1.0 Ex if present
        if "exalted" in asset_index:
            ex_i = asset_index["exalted"]
            prices[:, ex_i] = np.where(np.isnan(prices[:, ex_i]), 1.0, prices[:, ex_i])

        vol_ex = np.where(np.isfinite(prices) & np.isfinite(quantities), prices * quantities, np.nan)

        # Causal rolling 24h log-return volatility (uses strictly bars <= t)
        hourly_vol = _compute_causal_rolling_vol(prices, window=24)

        # Fixed consumption basket purchasing-power index (50% Divine, 30% Chaos, 20% Exalted)
        basket_index = _compute_basket_index(prices, asset_index, risk_cfg)

        return cls(
            league=league,
            slug=slug,
            hours=hours,
            asset_ids=asset_ids,
            asset_names=asset_names,
            asset_categories=asset_categories,
            asset_index=asset_index,
            prices=prices,
            quantities=quantities,
            vol_ex=vol_ex,
            hourly_vol=hourly_vol,
            basket_index=basket_index,
            assets_records=filtered_assets,
        )


def _compute_causal_rolling_vol(prices: np.ndarray, window: int = 24) -> np.ndarray:
    """Strictly causal rolling standard deviation of 1h log returns (no lookahead)."""
    n_t, n_a = prices.shape
    vol = np.full((n_t, n_a), 0.05, dtype=np.float64)
    if n_t < 3:
        return vol
    with np.errstate(divide="ignore", invalid="ignore"):
        log_p = np.where(prices > 0, np.log(prices), np.nan)
    rets = np.full((n_t, n_a), np.nan, dtype=np.float64)
    rets[1:] = log_p[1:] - log_p[:-1]
    # Clip extreme single-bar glitches for vol estimation
    rets = np.clip(rets, -1.5, 1.5)

    valid = np.isfinite(rets).astype(np.float64)
    r_zero = np.where(np.isfinite(rets), rets, 0.0)
    r2_zero = r_zero * r_zero

    c_cnt = np.cumsum(valid, axis=0)
    c_sum = np.cumsum(r_zero, axis=0)
    c_sum2 = np.cumsum(r2_zero, axis=0)

    w_cnt = c_cnt.copy()
    w_sum = c_sum.copy()
    w_sum2 = c_sum2.copy()
    w_cnt[window:] -= c_cnt[:-window]
    w_sum[window:] -= c_sum[:-window]
    w_sum2[window:] -= c_sum2[:-window]

    with np.errstate(divide="ignore", invalid="ignore"):
        mean = w_sum / np.maximum(w_cnt, 1.0)
        var = np.maximum(0.0, (w_sum2 / np.maximum(w_cnt, 1.0)) - mean * mean)
        std = np.sqrt(var)
    vol = np.where(w_cnt >= 3, np.clip(std, 0.005, 0.50), 0.05)
    return vol


def _compute_basket_index(
    prices: np.ndarray,
    asset_index: dict[str, int],
    risk_cfg: dict[str, Any],
) -> np.ndarray:
    """Compute consumption basket cost in Exalted Orbs, normalized to 1.0 at first valid bar."""
    n_t = prices.shape[0]
    weights = risk_cfg.get("consumption_basket", {}).get("weights", [])
    series_list: list[tuple[float, np.ndarray]] = []

    for item in weights:
        aid = str(item["asset_id"]).strip().lower()
        w = float(item["weight"])
        if aid == "exalted":
            series_list.append((w, np.ones(n_t, dtype=np.float64)))
        elif aid in asset_index:
            s = prices[:, asset_index[aid]].copy()
            # Forward-fill occasional missing hours causally
            last = np.nan
            for i in range(n_t):
                if np.isfinite(s[i]) and s[i] > 0:
                    last = s[i]
                elif np.isfinite(last):
                    s[i] = last
            # Back-fill only leading NaNs with first observed value for baseline normalization
            first_valid = np.flatnonzero(np.isfinite(s) & (s > 0))
            if first_valid.size > 0:
                s[: first_valid[0]] = s[first_valid[0]]
                series_list.append((w, s))

    if not series_list:
        return np.ones(n_t, dtype=np.float64)

    # Hold fixed physical quantities of each basket item bought with 1.0 Ex at t=0
    total_w = sum(w for w, _ in series_list)
    basket = np.zeros(n_t, dtype=np.float64)
    for w, s in series_list:
        norm_w = w / total_w
        qty_at_t0 = norm_w / max(s[0], 1e-9)
        basket += qty_at_t0 * s
    return np.maximum(basket, 1e-6)


@dataclass
class TradeDecision:
    """A single-path trade decision emitted at decision hour t using ONLY bars <= t-1."""

    strategy_id: str
    kind: str  # "recipe" | "long_hold"
    decision_idx: int
    obs_idx: int
    input_asset_id: str
    input_qty: int
    output_asset_id: str
    output_qty: int
    hold_hours: int  # 0 for recipe (sell on entry_idx + exit_lag), >=1 for directional long hold
    expected_gross_roi_obs: float
    legacy_predicted_gold: int
    settlement_asset_id: str = "exalted"
    recipe_unit_input_qty: int = 1
    recipe_unit_output_qty: int = 1


@dataclass
class BranchOutcome:
    pnl_ex: float
    gold_spent: int
    roi: float


@dataclass
class SimulatedTradeResult:
    strategy_id: str
    kind: str
    decision_idx: int
    entry_idx: int
    exit_idx: int
    delay_hours: int
    capital_committed_ex: float
    full_fill: BranchOutcome
    partial_fill: BranchOutcome
    zero_fill: BranchOutcome
    expected_pnl_ex: float
    expected_roi: float
    expected_gold: float
    legacy_predicted_gold: int
    liquidity_tier: str
    blocked_by_gold: bool = False
    skipped_missing_price: bool = False


@dataclass
class BacktestSummary:
    league: str
    slug: str
    strategy_name: str
    account_profile: str
    delay_hours: int
    gold_multiplier: float
    settlement_asset_id: str
    decisions_considered: int
    trades_executed: int
    trades_skipped_missing: int
    trades_blocked_by_gold: int
    gold_exhausted_hour_idx: int | None
    initial_capital_ex: float
    final_capital_ex: float
    nominal_net_roi: float
    real_basket_roi: float
    full_fill_only_nominal_roi: float
    full_fill_only_real_basket_roi: float
    total_gold_spent: int
    ex_per_10k_gold: float
    legacy_vs_true_gold_ratio: float
    win_rate: float
    mean_trade_roi: float
    median_trade_roi: float
    p10_trade_roi: float
    max_drawdown_real: float
    extra: dict[str, Any] = field(default_factory=dict)


def _slippage_frac(
    risk_cfg: dict[str, Any],
    hourly_vol: float,
    trade_ex: float,
    hourly_vol_ex: float,
) -> float:
    sm = risk_cfg["slippage_model"]
    base_bps = float(sm["base_half_spread_bps"])
    vol_bps = float(sm["volatility_multiplier"]) * hourly_vol * 10_000.0
    max_part = float(sm["max_hourly_volume_participation"])
    vol_cap = max(1.0, hourly_vol_ex * max_part) if math.isfinite(hourly_vol_ex) and hourly_vol_ex > 0 else 1.0
    impact_bps = float(sm["liquidity_impact_bps_at_cap"]) * min(3.0, trade_ex / vol_cap)
    total_bps = min(float(sm["max_slippage_bps"]), base_bps + vol_bps + impact_bps)
    return total_bps / 10_000.0


def _liquidity_branch_cfg(risk_cfg: dict[str, Any], bottleneck_vol_ex: float) -> tuple[str, dict[str, Any]]:
    eb = risk_cfg["execution_branches"]
    v = bottleneck_vol_ex if math.isfinite(bottleneck_vol_ex) and bottleneck_vol_ex > 0 else 0.0
    if v >= float(eb["high_liquidity"]["min_hourly_volume_ex"]):
        return "high_liquidity", eb["high_liquidity"]
    if v >= float(eb["medium_liquidity"]["min_hourly_volume_ex"]):
        return "medium_liquidity", eb["medium_liquidity"]
    return "low_liquidity", eb["low_liquidity"]


def simulate_trade_decision(
    panel: LeagueMarketPanel,
    decision: TradeDecision,
    fee_schedule: GoldFeeSchedule,
    risk_cfg: dict[str, Any],
    *,
    delay_hours: int = 1,
    recipe_exit_lag_hours: int = 0,
    gold_multiplier: float = 1.0,
) -> SimulatedTradeResult:
    """Evaluate one trade decision under strict B_{t-1} -> B_{t+delay} clock and 3 execution branches."""
    assert decision.obs_idx < decision.decision_idx, "Lookahead violation: obs_idx must be strictly < decision_idx"
    n_t = len(panel.hours)

    # delay_hours == 0 is the theoretical zero-lag observation price (obs_idx);
    # delay_hours >= 1 enforces earliest fill at decision_idx + delay_hours (so delay=1 => B_{t+1}).
    entry_idx = decision.obs_idx if delay_hours == 0 else decision.decision_idx + delay_hours
    if decision.kind == "recipe":
        exit_idx = entry_idx if delay_hours == 0 else entry_idx + recipe_exit_lag_hours
    else:
        exit_idx = entry_idx + max(1, decision.hold_hours)

    in_idx = panel.asset_index.get(decision.input_asset_id)
    out_idx = panel.asset_index.get(decision.output_asset_id)
    settle_id = decision.settlement_asset_id
    settle_idx = panel.asset_index.get(settle_id)

    zero_out = BranchOutcome(pnl_ex=0.0, gold_spent=0, roi=0.0)
    if (
        in_idx is None
        or out_idx is None
        or entry_idx >= n_t
        or exit_idx >= n_t
        or not math.isfinite(panel.prices[entry_idx, in_idx])
        or not math.isfinite(panel.prices[exit_idx, out_idx])
        or panel.prices[entry_idx, in_idx] <= 0
        or panel.prices[exit_idx, out_idx] <= 0
    ):
        return SimulatedTradeResult(
            strategy_id=decision.strategy_id,
            kind=decision.kind,
            decision_idx=decision.decision_idx,
            entry_idx=min(entry_idx, n_t - 1),
            exit_idx=min(exit_idx, n_t - 1),
            delay_hours=delay_hours,
            capital_committed_ex=0.0,
            full_fill=zero_out,
            partial_fill=zero_out,
            zero_fill=zero_out,
            expected_pnl_ex=0.0,
            expected_roi=0.0,
            expected_gold=0.0,
            legacy_predicted_gold=decision.legacy_predicted_gold,
            liquidity_tier="low_liquidity",
            skipped_missing_price=True,
        )

    buy_mid = float(panel.prices[entry_idx, in_idx])
    sell_mid = float(panel.prices[exit_idx, out_idx])
    in_vol_ex = float(panel.vol_ex[entry_idx, in_idx]) if math.isfinite(panel.vol_ex[entry_idx, in_idx]) else 0.0
    out_vol_ex = float(panel.vol_ex[exit_idx, out_idx]) if math.isfinite(panel.vol_ex[exit_idx, out_idx]) else 0.0
    in_hvol = float(panel.hourly_vol[entry_idx, in_idx])
    out_hvol = float(panel.hourly_vol[exit_idx, out_idx])

    raw_buy_notional = buy_mid * decision.input_qty
    raw_sell_notional = sell_mid * decision.output_qty

    if delay_hours == 0:
        buy_slip = 0.0
        sell_slip = 0.0
    else:
        buy_slip = _slippage_frac(risk_cfg, in_hvol, raw_buy_notional, in_vol_ex)
        sell_slip = _slippage_frac(risk_cfg, out_hvol, raw_sell_notional, out_vol_ex)

    exec_buy_price = buy_mid * (1.0 + buy_slip)
    exec_sell_price = sell_mid * (1.0 - sell_slip)

    full_cost_ex = exec_buy_price * decision.input_qty
    full_rev_ex = exec_sell_price * decision.output_qty
    full_pnl_ex = full_rev_ex - full_cost_ex

    # Settlement asset price in Ex (for computing receive-side unit count on exit leg)
    if settle_id == "exalted" or settle_idx is None or not math.isfinite(panel.prices[exit_idx, settle_idx]):
        settle_price_ex = 1.0
        settle_cat = "currency"
        settle_id_eff = "exalted"
    else:
        settle_price_ex = float(panel.prices[exit_idx, settle_idx])
        settle_cat = panel.asset_categories[settle_idx]
        settle_id_eff = settle_id

    # Buy leg gold: pay settlement -> receive input_qty of input_asset
    buy_gold = fee_schedule.leg_gold_cost(
        pay_asset_id="exalted",
        pay_qty=full_cost_ex,
        pay_category="currency",
        pay_price_ex=1.0,
        receive_asset_id=decision.input_asset_id,
        receive_qty=decision.input_qty,
        receive_category=panel.asset_categories[in_idx],
        receive_price_ex=buy_mid,
        multiplier=gold_multiplier,
    )

    # Exit leg gold: pay output_asset -> receive settlement units
    full_settle_qty = full_rev_ex / max(settle_price_ex, 1e-9)
    full_sell_gold = fee_schedule.leg_gold_cost(
        pay_asset_id=decision.output_asset_id,
        pay_qty=decision.output_qty,
        pay_category=panel.asset_categories[out_idx],
        pay_price_ex=sell_mid,
        receive_asset_id=settle_id_eff,
        receive_qty=full_settle_qty,
        receive_category=settle_cat,
        receive_price_ex=settle_price_ex,
        multiplier=gold_multiplier,
    )

    full_branch = BranchOutcome(
        pnl_ex=full_pnl_ex,
        gold_spent=buy_gold + full_sell_gold,
        roi=full_pnl_ex / max(full_cost_ex, 1e-9),
    )

    # Liquidity tier & 3-branch probabilities
    bottleneck_vol = min(in_vol_ex, out_vol_ex) if (in_vol_ex > 0 and out_vol_ex > 0) else max(in_vol_ex, out_vol_ex)
    liq_tier, bcfg = _liquidity_branch_cfg(risk_cfg, bottleneck_vol)

    # Branch 2: Partial fill (buy order fills partial_fill_ratio; upfront buy_gold is NOT refunded!)
    p_ratio = float(bcfg["partial_fill_ratio"])
    filled_in_qty = max(1, int(math.floor(decision.input_qty * p_ratio))) if decision.input_qty > 1 else 0
    extra_orphan_slip = float(bcfg["orphan_unwind_extra_slippage_bps"]) / 10_000.0

    if filled_in_qty <= 0:
        partial_branch = BranchOutcome(pnl_ex=0.0, gold_spent=buy_gold, roi=0.0)
    elif decision.kind == "recipe":
        unit_in = max(1, decision.recipe_unit_input_qty)
        unit_out = max(1, decision.recipe_unit_output_qty)
        done_batches = filled_in_qty // unit_in
        orphan_in = filled_in_qty - done_batches * unit_in
        partial_cost_ex = exec_buy_price * filled_in_qty
        # Completed batches sell output normally
        done_rev_ex = exec_sell_price * (done_batches * unit_out)
        # Orphan inputs must be unwound back to settlement with extra adverse slippage
        orphan_sell_price = float(panel.prices[exit_idx, in_idx]) if math.isfinite(panel.prices[exit_idx, in_idx]) else buy_mid
        orphan_rev_ex = orphan_in * orphan_sell_price * max(0.1, 1.0 - buy_slip - extra_orphan_slip)
        partial_rev_ex = done_rev_ex + orphan_rev_ex
        partial_pnl_ex = partial_rev_ex - partial_cost_ex

        partial_sell_gold = 0
        if done_batches > 0:
            partial_sell_gold += fee_schedule.leg_gold_cost(
                pay_asset_id=decision.output_asset_id,
                pay_qty=done_batches * unit_out,
                pay_category=panel.asset_categories[out_idx],
                pay_price_ex=sell_mid,
                receive_asset_id=settle_id_eff,
                receive_qty=done_rev_ex / max(settle_price_ex, 1e-9),
                receive_category=settle_cat,
                receive_price_ex=settle_price_ex,
                multiplier=gold_multiplier,
            )
        if orphan_in > 0:
            partial_sell_gold += fee_schedule.leg_gold_cost(
                pay_asset_id=decision.input_asset_id,
                pay_qty=orphan_in,
                pay_category=panel.asset_categories[in_idx],
                pay_price_ex=orphan_sell_price,
                receive_asset_id=settle_id_eff,
                receive_qty=orphan_rev_ex / max(settle_price_ex, 1e-9),
                receive_category=settle_cat,
                receive_price_ex=settle_price_ex,
                multiplier=gold_multiplier,
            )
        partial_branch = BranchOutcome(
            pnl_ex=partial_pnl_ex,
            gold_spent=buy_gold + partial_sell_gold,
            roi=partial_pnl_ex / max(full_cost_ex, 1e-9),
        )
    else:
        # Directional long hold partial fill: only filled_in_qty participates, upfront buy_gold still paid
        partial_cost_ex = exec_buy_price * filled_in_qty
        partial_rev_ex = exec_sell_price * filled_in_qty
        partial_pnl_ex = partial_rev_ex - partial_cost_ex
        partial_sell_gold = fee_schedule.leg_gold_cost(
            pay_asset_id=decision.output_asset_id,
            pay_qty=filled_in_qty,
            pay_category=panel.asset_categories[out_idx],
            pay_price_ex=sell_mid,
            receive_asset_id=settle_id_eff,
            receive_qty=partial_rev_ex / max(settle_price_ex, 1e-9),
            receive_category=settle_cat,
            receive_price_ex=settle_price_ex,
            multiplier=gold_multiplier,
        )
        partial_branch = BranchOutcome(
            pnl_ex=partial_pnl_ex,
            gold_spent=buy_gold + partial_sell_gold,
            roi=partial_pnl_ex / max(full_cost_ex, 1e-9),
        )

    # Branch 3: Zero fill (cancelled order loses upfront buy_gold, 0 PnL)
    zero_branch = BranchOutcome(pnl_ex=0.0, gold_spent=buy_gold, roi=0.0)

    if delay_hours == 0:
        w_full, w_part, w_zero = 1.0, 0.0, 0.0
    else:
        w_full = float(bcfg["full_fill_prob"])
        w_part = float(bcfg["partial_fill_prob"])
        w_zero = float(bcfg["zero_fill_prob"])

    exp_pnl = w_full * full_branch.pnl_ex + w_part * partial_branch.pnl_ex + w_zero * zero_branch.pnl_ex
    exp_gold = w_full * full_branch.gold_spent + w_part * partial_branch.gold_spent + w_zero * zero_branch.gold_spent
    exp_roi = exp_pnl / max(full_cost_ex, 1e-9)

    return SimulatedTradeResult(
        strategy_id=decision.strategy_id,
        kind=decision.kind,
        decision_idx=decision.decision_idx,
        entry_idx=entry_idx,
        exit_idx=exit_idx,
        delay_hours=delay_hours,
        capital_committed_ex=full_cost_ex,
        full_fill=full_branch,
        partial_fill=partial_branch,
        zero_fill=zero_branch,
        expected_pnl_ex=exp_pnl,
        expected_roi=exp_roi,
        expected_gold=exp_gold,
        legacy_predicted_gold=decision.legacy_predicted_gold,
        liquidity_tier=liq_tier,
    )


def evaluate_decision_stream(
    panel: LeagueMarketPanel,
    decisions: list[TradeDecision],
    fee_schedule: GoldFeeSchedule,
    risk_cfg: dict[str, Any],
    *,
    strategy_name: str,
    account_profile: str = "gold_abundant",
    delay_hours: int = 1,
    recipe_exit_lag_hours: int = 0,
    gold_multiplier: float = 1.0,
    settlement_asset_id: str = "exalted",
) -> tuple[BacktestSummary, list[SimulatedTradeResult]]:
    """Run an isolated single-league account simulation with hard gold budget and real basket accounting."""
    acct = risk_cfg["account_profiles"][account_profile]
    init_cap = float(acct["initial_capital_ex"])
    gold_balance = float(acct["initial_gold"])
    passive_gold_per_h = float(acct.get("hourly_passive_gold_income", 0.0))

    capital_ex = init_cap
    full_only_cap_ex = init_cap
    gold_spent_total = 0.0
    legacy_gold_total = 0.0
    blocked_gold = 0
    skipped_missing = 0
    gold_exhausted_hour: int | None = None

    executed: list[SimulatedTradeResult] = []
    real_equity_curve: list[float] = [init_cap / panel.basket_index[0]]
    last_hour_idx = 0

    # Group decisions strictly in chronological decision_idx order
    ordered = sorted(decisions, key=lambda d: (d.decision_idx, d.strategy_id))
    for dec in ordered:
        if dec.decision_idx > last_hour_idx:
            gold_balance += passive_gold_per_h * (dec.decision_idx - last_hour_idx)
            last_hour_idx = dec.decision_idx

        dec_with_settle = TradeDecision(
            **{**dec.__dict__, "settlement_asset_id": settlement_asset_id},
        )
        res = simulate_trade_decision(
            panel,
            dec_with_settle,
            fee_schedule,
            risk_cfg,
            delay_hours=delay_hours,
            recipe_exit_lag_hours=recipe_exit_lag_hours,
            gold_multiplier=gold_multiplier,
        )
        if res.skipped_missing_price:
            skipped_missing += 1
            continue

        # Must have enough free gold to cover worst-case upfront + exit leg gold
        required_gold = max(res.full_fill.gold_spent, res.partial_fill.gold_spent)
        if gold_balance < required_gold or capital_ex < res.capital_committed_ex * 0.25:
            res.blocked_by_gold = gold_balance < required_gold
            if res.blocked_by_gold:
                blocked_gold += 1
                if gold_exhausted_hour is None:
                    gold_exhausted_hour = dec.decision_idx
            continue

        # Scale down if remaining capital is lower than committed notional
        scale = min(1.0, capital_ex / max(res.capital_committed_ex, 1e-9))
        pnl = res.expected_pnl_ex * scale
        full_pnl = res.full_fill.pnl_ex * scale
        gold_used = res.expected_gold * scale

        capital_ex = max(0.0, capital_ex + pnl)
        full_only_cap_ex = max(0.0, full_only_cap_ex + full_pnl)
        gold_balance = max(0.0, gold_balance - gold_used)
        gold_spent_total += gold_used
        legacy_gold_total += res.legacy_predicted_gold * scale

        executed.append(res)
        b_idx = panel.basket_index[min(res.exit_idx, len(panel.basket_index) - 1)]
        real_equity_curve.append(capital_ex / b_idx)

    # Final purchasing power using end-of-league basket price
    end_basket = panel.basket_index[-1]
    start_real = init_cap / panel.basket_index[0]
    end_real = capital_ex / end_basket
    full_end_real = full_only_cap_ex / end_basket

    rois = np.array([r.expected_roi for r in executed], dtype=np.float64) if executed else np.array([], dtype=np.float64)
    wins = int(np.sum(rois > 0)) if rois.size > 0 else 0

    # Max drawdown in real purchasing power
    eq = np.array(real_equity_curve, dtype=np.float64)
    peaks = np.maximum.accumulate(eq)
    dd = np.where(peaks > 0, (peaks - eq) / peaks, 0.0)
    max_dd = float(np.max(dd)) if dd.size > 0 else 0.0

    net_ex = capital_ex - init_cap
    ex_per_10k_gold = (net_ex / (gold_spent_total / 10_000.0)) if gold_spent_total > 0 else 0.0
    gold_ratio = (legacy_gold_total / gold_spent_total) if gold_spent_total > 0 else 0.0

    summary = BacktestSummary(
        league=panel.league,
        slug=panel.slug,
        strategy_name=strategy_name,
        account_profile=account_profile,
        delay_hours=delay_hours,
        gold_multiplier=gold_multiplier,
        settlement_asset_id=settlement_asset_id,
        decisions_considered=len(decisions),
        trades_executed=len(executed),
        trades_skipped_missing=skipped_missing,
        trades_blocked_by_gold=blocked_gold,
        gold_exhausted_hour_idx=gold_exhausted_hour,
        initial_capital_ex=round(init_cap, 2),
        final_capital_ex=round(capital_ex, 2),
        nominal_net_roi=round((capital_ex - init_cap) / init_cap, 4),
        real_basket_roi=round((end_real - start_real) / start_real, 4),
        full_fill_only_nominal_roi=round((full_only_cap_ex - init_cap) / init_cap, 4),
        full_fill_only_real_basket_roi=round((full_end_real - start_real) / start_real, 4),
        total_gold_spent=int(round(gold_spent_total)),
        ex_per_10k_gold=round(ex_per_10k_gold, 4),
        legacy_vs_true_gold_ratio=round(gold_ratio, 4),
        win_rate=round(wins / len(executed), 4) if executed else 0.0,
        mean_trade_roi=round(float(np.mean(rois)), 4) if rois.size > 0 else 0.0,
        median_trade_roi=round(float(np.median(rois)), 4) if rois.size > 0 else 0.0,
        p10_trade_roi=round(float(np.percentile(rois, 10)), 4) if rois.size > 0 else 0.0,
        max_drawdown_real=round(max_dd, 4),
    )
    return summary, executed
