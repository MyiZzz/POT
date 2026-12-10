"""Stage 1 Ablation Engine: Basket Reserve + Optimal Settlement + Methods #17/#18/#19 + Methods #1/#3."""

from __future__ import annotations

import dataclasses
import math
from dataclasses import dataclass, field
from typing import Any

import numpy as np

from pot_research.gold_fees import GoldFeeSchedule
from pot_research.gold_scheduler import (
    BatchCandidate,
    GoldRegime,
    GoldRegimeController,
    GoldSchedulerConfig,
    GoldState,
    greedy_batch_schedule,
)
from pot_research.recipes import ResolvedRecipe
from pot_research.simulator import (
    LeagueMarketPanel,
    _liquidity_branch_cfg,
    _slippage_frac,
)


def choose_optimal_settlement(
    panel: LeagueMarketPanel,
    hour_idx: int,
    rev_ex: float,
    fee_schedule: GoldFeeSchedule,
    gold_multiplier: float = 1.0,
) -> tuple[str, float, int]:
    """Pick the lowest-gold feasible settlement currency among Divine / Chaos / Exalted."""
    candidates: list[tuple[int, str, float]] = []

    # Exalted is always feasible
    ex_gold = fee_schedule.leg_gold_cost(
        pay_asset_id="output",
        pay_qty=1,
        pay_category="currency",
        pay_price_ex=rev_ex,
        receive_asset_id="exalted",
        receive_qty=rev_ex,
        receive_category="currency",
        receive_price_ex=1.0,
        multiplier=gold_multiplier,
    )
    candidates.append((ex_gold, "exalted", 1.0))

    for cid, min_units in (("divine", 0.5), ("chaos", 1.0)):
        c_idx = panel.asset_index.get(cid)
        if c_idx is None:
            continue
        c_price = panel.prices[hour_idx, c_idx]
        if not (math.isfinite(c_price) and c_price > 0):
            continue
        units = rev_ex / c_price
        if units < min_units:
            continue
        g = fee_schedule.leg_gold_cost(
            pay_asset_id="output",
            pay_qty=1,
            pay_category="currency",
            pay_price_ex=rev_ex,
            receive_asset_id=cid,
            receive_qty=units,
            receive_category="currency",
            receive_price_ex=c_price,
            multiplier=gold_multiplier,
        )
        candidates.append((g, cid, float(c_price)))

    candidates.sort(key=lambda x: x[0])
    best_gold, best_id, best_price = candidates[0]
    return best_id, best_price, best_gold


@dataclass
class Stage1RunSummary:
    league: str
    slug: str
    variant: str
    gold_scenario: str
    trades_executed: int
    subpath_counts: dict[str, int]
    gold_blocked_hours: int
    regime_hours: dict[str, int]
    initial_basket_units: float
    final_basket_units: float
    real_basket_roi: float
    nominal_ex_roi: float
    total_gold_spent: int
    final_gold_balance: int
    real_basket_gain_per_100k_gold: float
    win_rate: float
    mean_trade_roi: float
    max_drawdown_real: float
    notes: list[str] = field(default_factory=list)


def _divine_price_at(panel: LeagueMarketPanel, idx: int) -> float:
    d_idx = panel.asset_index.get("divine")
    if d_idx is not None and math.isfinite(panel.prices[idx, d_idx]) and panel.prices[idx, d_idx] > 0:
        return float(panel.prices[idx, d_idx])
    return 100.0 * float(panel.basket_index[idx])


def _expected_recipe_batch_obs(
    panel: LeagueMarketPanel,
    obs: int,
    rec: ResolvedRecipe,
    in_i: int,
    out_i: int,
    fee_schedule: GoldFeeSchedule,
    risk_cfg: dict[str, Any],
    *,
    subpath: str,
    use_optimal_settlement: bool,
    gold_multiplier: float = 1.0,
) -> tuple[float, float, float, float, str] | None:
    """Estimate (expected_profit_ex, capital_req_ex, expected_gold, worst_node_gold, settlement_id) using ONLY B_{t-1}."""
    p_in = float(panel.prices[obs, in_i])
    p_out = float(panel.prices[obs, out_i])
    if not (math.isfinite(p_in) and math.isfinite(p_out) and p_in > 0 and p_out > 0):
        return None

    v_in = float(panel.vol_ex[obs, in_i]) if math.isfinite(panel.vol_ex[obs, in_i]) else 0.0
    v_out = float(panel.vol_ex[obs, out_i]) if math.isfinite(panel.vol_ex[obs, out_i]) else 0.0
    hvol_in = float(panel.hourly_vol[obs, in_i])
    hvol_out = float(panel.hourly_vol[obs, out_i])

    in_notional = p_in * rec.input_qty
    out_notional = p_out * rec.output_qty

    slip_in = _slippage_frac(risk_cfg, hvol_in, in_notional, v_in)
    slip_out = _slippage_frac(risk_cfg, hvol_out, out_notional, v_out)

    # Buy leg gold (0 if already holding input inventory in subpath 2)
    if subpath == "inv_input_craft":
        buy_gold = 0
        # Saving direct-sale gold of raw inputs is already implicit vs liquidating raw inputs!
        effective_buy_ex = in_notional * (1.0 - slip_in)  # Opportunity cost = liquidating inputs now
        cap_req_ex = 0.0
    else:
        buy_gold = fee_schedule.leg_gold_cost(
            pay_asset_id="exalted",
            pay_qty=in_notional,
            pay_category="currency",
            pay_price_ex=1.0,
            receive_asset_id=rec.input_asset_id,
            receive_qty=rec.input_qty,
            receive_category=rec.input_category,
            receive_price_ex=p_in,
            multiplier=gold_multiplier,
        )
        effective_buy_ex = in_notional * (1.0 + slip_in)
        cap_req_ex = effective_buy_ex

    effective_sell_ex = out_notional * (1.0 - slip_out)
    if use_optimal_settlement:
        settle_id, _, sell_gold = choose_optimal_settlement(panel, obs, effective_sell_ex, fee_schedule, gold_multiplier)
    else:
        settle_id = "exalted"
        sell_gold = fee_schedule.leg_gold_cost(
            pay_asset_id=rec.output_asset_id,
            pay_qty=rec.output_qty,
            pay_category=rec.output_category,
            pay_price_ex=p_out,
            receive_asset_id="exalted",
            receive_qty=effective_sell_ex,
            receive_category="currency",
            receive_price_ex=1.0,
            multiplier=gold_multiplier,
        )

    bottleneck_vol = min(v_in, v_out) if (v_in > 0 and v_out > 0) else max(v_in, v_out)
    _, bcfg = _liquidity_branch_cfg(risk_cfg, bottleneck_vol)

    if subpath == "inv_output_sell_first":
        # Subpath 1: sell existing output inventory first, then replenish via buying inputs & crafting
        # Lower adverse fill risk because exit is locked immediately; no orphan risk on output leg
        exp_profit_ex = (effective_sell_ex - effective_buy_ex) * 0.85
        exp_gold = float(buy_gold + sell_gold)
        worst_node_gold = float(buy_gold + math.ceil(sell_gold * 1.20))
        return exp_profit_ex, effective_buy_ex, exp_gold, worst_node_gold, settle_id

    if subpath == "inv_input_craft":
        # Subpath 2: craft existing raw inputs into output and sell; no buy-leg partial/zero fill risk
        exp_profit_ex = (effective_sell_ex - effective_buy_ex) * 0.90
        exp_gold = float(sell_gold)
        worst_node_gold = float(math.ceil(sell_gold * 1.20))
        return exp_profit_ex, cap_req_ex, exp_gold, worst_node_gold, settle_id

    # Subpath 3: no inventory -> buy inputs, craft, sell output (expected value across 3 branches)
    w_full = float(bcfg["full_fill_prob"])
    w_part = float(bcfg["partial_fill_prob"])
    w_zero = float(bcfg["zero_fill_prob"])
    p_ratio = float(bcfg["partial_fill_ratio"])
    extra_orphan_slip = float(bcfg["orphan_unwind_extra_slippage_bps"]) / 10_000.0

    full_pnl = effective_sell_ex - effective_buy_ex
    # Partial fill of 1 batch -> all filled inputs become orphan and unwind at extra slippage
    orphan_pnl = -(in_notional * p_ratio) * (2.0 * slip_in + extra_orphan_slip)
    exp_profit_ex = w_full * full_pnl + w_part * orphan_pnl
    exp_gold = w_full * (buy_gold + sell_gold) + w_part * (buy_gold + sell_gold * 0.5) + w_zero * buy_gold
    worst_node_gold = float(buy_gold + math.ceil(sell_gold * 1.20))
    return exp_profit_ex, cap_req_ex, exp_gold, worst_node_gold, settle_id


def run_stage1_variant(
    panel: LeagueMarketPanel,
    recipes: list[ResolvedRecipe],
    fee_schedule: GoldFeeSchedule,
    risk_cfg: dict[str, Any],
    *,
    variant: str,
    gold_scenario: str,
    initial_capital_ex: float = 1000.0,
    initial_gold: float = 150_000.0,
    hourly_gold_income: float = 0.0,
    gold_multiplier: float = 1.0,
    delay_hours: int = 1,
    anomaly_mask: np.ndarray | None = None,
) -> Stage1RunSummary:
    """Run one Stage 1 ablation variant on a single league with strict B_{t-1} -> B_{t+1} execution.

    Variants:
      - S0_baseline_verified_ex: Exalted cash reserve, Ex settlement, legacy ROI ranking
      - S1a_basket_reserve_only: Basket purchasing-power reserve + optimal settlement, legacy ROI ranking
      - S1b_plus_gold_scheduler_17_18_19: S1a + Methods #17/#18/#19 gold scheduler & shadow price
      - S1c_plus_inventory_paths_1_3: S1b + Method #1 (3 inventory subpaths) + Method #3 (negative spread substitution)
    """
    use_basket_reserve = variant != "S0_baseline_verified_ex"
    use_optimal_settlement = variant != "S0_baseline_verified_ex"
    use_gold_scheduler = variant in ("S1b_plus_gold_scheduler_17_18_19", "S1c_plus_inventory_paths_1_3")
    use_inventory_paths = variant == "S1c_plus_inventory_paths_1_3"

    n_t = len(panel.hours)
    max_part = float(risk_cfg["slippage_model"]["max_hourly_volume_participation"])

    indexed: list[tuple[ResolvedRecipe, int, int]] = []
    for rec in recipes:
        in_i = panel.asset_index.get(rec.input_asset_id)
        out_i = panel.asset_index.get(rec.output_asset_id)
        if in_i is not None and out_i is not None:
            indexed.append((rec, in_i, out_i))

    # Account state: either Exalted cash OR fixed consumption-basket units (prevents Ex inflation drag)
    start_basket_px = float(panel.basket_index[0])
    init_basket_units = initial_capital_ex / start_basket_px
    reserve_basket_units = init_basket_units
    cash_ex = initial_capital_ex

    # Physical non-negative inventory for Method #1 (subpaths 1 & 2) and Method #3 (negative-spread substitute)
    inventory: dict[str, int] = {}
    inv_avg_cost_basket: dict[str, float] = {}

    sched_cfg = GoldSchedulerConfig()
    buf_gold = min(sched_cfg.buffer_gold, initial_gold * sched_cfg.buffer_fraction_of_initial) if use_gold_scheduler else 0.0
    gold_state = GoldState(balance=initial_gold, locked=0.0, exit_reserve=0.0, buffer=buf_gold)
    controller = GoldRegimeController(sched_cfg, initial_gold)

    subpath_counts: dict[str, int] = {
        "inv_output_sell_first": 0,
        "inv_input_craft": 0,
        "no_inv_craft": 0,
        "neg_spread_substitute": 0,
    }
    regime_hours: dict[str, int] = {r.value: 0 for r in GoldRegime}
    trade_rois: list[float] = []
    real_equity_curve: list[float] = [init_basket_units]
    total_gold_spent = 0.0
    gold_blocked_hours = 0

    def current_liquid_ex(idx: int) -> float:
        if use_basket_reserve:
            return reserve_basket_units * float(panel.basket_index[idx])
        return cash_ex

    def add_ex_pnl(idx: int, delta_ex: float) -> None:
        nonlocal reserve_basket_units, cash_ex
        if use_basket_reserve:
            reserve_basket_units = max(0.0, reserve_basket_units + delta_ex / float(panel.basket_index[idx]))
        else:
            cash_ex = max(0.0, cash_ex + delta_ex)

    def mark_inventory_basket(idx: int) -> float:
        total_ex = 0.0
        for aid, qty in inventory.items():
            if qty <= 0:
                continue
            a_i = panel.asset_index.get(aid)
            if a_i is not None and math.isfinite(panel.prices[idx, a_i]) and panel.prices[idx, a_i] > 0:
                total_ex += qty * float(panel.prices[idx, a_i])
        return total_ex / float(panel.basket_index[idx])

    def compute_exit_reserve_gold(idx: int) -> float:
        """Method #17: reserve gold needed to emergency-exit current inventory."""
        if not inventory:
            return 0.0
        reserve = 0.0
        for aid, qty in inventory.items():
            if qty <= 0:
                continue
            a_i = panel.asset_index.get(aid)
            if a_i is None or not math.isfinite(panel.prices[idx, a_i]):
                continue
            val_ex = qty * float(panel.prices[idx, a_i])
            _, _, g = choose_optimal_settlement(panel, idx, val_ex, fee_schedule, gold_multiplier)
            reserve += g
        return reserve

    for t in range(1, n_t - delay_hours):
        obs = t - 1
        exec_idx = t + delay_hours

        # Accrue hourly mapping gold income (if scenario includes active mapping)
        gold_state.balance += hourly_gold_income
        gold_state.locked = 0.0
        gold_state.exit_reserve = compute_exit_reserve_gold(obs) if use_gold_scheduler else 0.0

        liquid_ex = current_liquid_ex(obs)
        div_px = _divine_price_at(panel, obs)
        max_cap_this_hour = liquid_ex * 0.25  # Risk cap per hour

        # Build candidate atomic batches strictly from B_{t-1}
        batch_candidates: list[BatchCandidate] = []
        for rec, in_i, out_i in indexed:
            if anomaly_mask is not None and (anomaly_mask[obs, in_i] or anomaly_mask[obs, out_i]):
                continue
            p_in = panel.prices[obs, in_i]
            p_out = panel.prices[obs, out_i]
            if not (math.isfinite(p_in) and math.isfinite(p_out) and p_in > 0 and p_out > 0):
                continue

            v_in = float(panel.vol_ex[obs, in_i]) if math.isfinite(panel.vol_ex[obs, in_i]) else 0.0
            v_out = float(panel.vol_ex[obs, out_i]) if math.isfinite(panel.vol_ex[obs, out_i]) else 0.0
            if min(v_in, v_out) < 50.0:
                continue

            unit_cap_ex = p_in * rec.input_qty
            unit_out_ex = p_out * rec.output_qty
            gross_spread = (unit_out_ex - unit_cap_ex) / unit_cap_ex
            if abs(gross_spread) > 2.5:
                continue

            # Method #3: Negative spread substitution — output cheaper than input replacement cost
            if use_inventory_paths and rec.irreversible and gross_spread <= -0.05:
                inv_val_basket = mark_inventory_basket(obs)
                total_eq_basket = reserve_basket_units + inv_val_basket
                cur_out_qty = inventory.get(rec.output_asset_id, 0)
                max_inv_units = max(1, int(math.floor((total_eq_basket * 0.04 * float(panel.basket_index[obs])) / p_out)))
                if cur_out_qty < max_inv_units and inv_val_basket < total_eq_basket * 0.25:
                    # Buy discounted output directly instead of crafting; very low buy gold (1 unit!)
                    slip_out = _slippage_frac(risk_cfg, float(panel.hourly_vol[obs, out_i]), unit_out_ex, v_out)
                    buy_out_gold = fee_schedule.leg_gold_cost(
                        pay_asset_id="exalted",
                        pay_qty=unit_out_ex,
                        pay_category="currency",
                        pay_price_ex=1.0,
                        receive_asset_id=rec.output_asset_id,
                        receive_qty=rec.output_qty,
                        receive_category=rec.output_category,
                        receive_price_ex=p_out,
                        multiplier=gold_multiplier,
                    )
                    # Conservative expected edge = half of discount minus entry/exit slippage
                    discount_ex = (unit_cap_ex - unit_out_ex) * 0.50 - unit_out_ex * (2.5 * slip_out)
                    if discount_ex > 0:
                        batch_candidates.append(
                            BatchCandidate(
                                candidate_id=f"sub:{rec.id}:0",
                                recipe_id=rec.id,
                                subpath="neg_spread_substitute",
                                batch_index=0,
                                expected_profit_ex=discount_ex,
                                capital_hours_ex=unit_out_ex * 6.0,
                                capital_required_ex=unit_out_ex * (1.0 + slip_out),
                                expected_gold_cost=float(buy_out_gold),
                                worst_node_gold=float(buy_out_gold),
                                settlement_asset_id="exalted",
                                payload=(rec, in_i, out_i),
                            )
                        )
                continue

            if gross_spread <= 0.02:
                continue

            # Determine max feasible batches by hourly liquidity participation
            bottleneck_vol = min(v_in, v_out)
            max_batches_liq = max(1, min(6, int(math.floor((bottleneck_vol * max_part) / max(unit_cap_ex, 1e-6)))))

            # Method #1 Subpath 2: existing raw input inventory -> craft & sell (0 buy gold!)
            inv_in = inventory.get(rec.input_asset_id, 0) if use_inventory_paths else 0
            sub2_batches = min(max_batches_liq, inv_in // rec.input_qty)
            if sub2_batches > 0:
                est = _expected_recipe_batch_obs(
                    panel, obs, rec, in_i, out_i, fee_schedule, risk_cfg,
                    subpath="inv_input_craft", use_optimal_settlement=use_optimal_settlement, gold_multiplier=gold_multiplier
                )
                if est is not None and est[0] > 0:
                    for b in range(sub2_batches):
                        batch_candidates.append(
                            BatchCandidate(
                                candidate_id=f"s2:{rec.id}:{b}",
                                recipe_id=rec.id,
                                subpath="inv_input_craft",
                                batch_index=b,
                                expected_profit_ex=est[0],
                                capital_hours_ex=max(unit_out_ex * 1.0, 1.0),
                                capital_required_ex=0.0,
                                expected_gold_cost=est[2],
                                worst_node_gold=est[3],
                                settlement_asset_id=est[4],
                                payload=(rec, in_i, out_i),
                            )
                        )

            # Method #1 Subpath 1: existing output inventory -> sell output first, replenish via inputs
            inv_out = inventory.get(rec.output_asset_id, 0) if use_inventory_paths else 0
            sub1_batches = min(max_batches_liq, inv_out // rec.output_qty)
            if sub1_batches > 0:
                est = _expected_recipe_batch_obs(
                    panel, obs, rec, in_i, out_i, fee_schedule, risk_cfg,
                    subpath="inv_output_sell_first", use_optimal_settlement=use_optimal_settlement, gold_multiplier=gold_multiplier
                )
                if est is not None and est[0] > 0:
                    for b in range(sub1_batches):
                        batch_candidates.append(
                            BatchCandidate(
                                candidate_id=f"s1:{rec.id}:{b}",
                                recipe_id=rec.id,
                                subpath="inv_output_sell_first",
                                batch_index=b,
                                expected_profit_ex=est[0],
                                capital_hours_ex=max(est[1] * 1.5, 1.0),
                                capital_required_ex=est[1],
                                expected_gold_cost=est[2],
                                worst_node_gold=est[3],
                                settlement_asset_id=est[4],
                                payload=(rec, in_i, out_i),
                            )
                        )

            # Method #1 Subpath 3: no inventory -> buy inputs, craft, sell output
            sub3_batches = max(0, max_batches_liq - sub1_batches - sub2_batches)
            if sub3_batches > 0:
                est = _expected_recipe_batch_obs(
                    panel, obs, rec, in_i, out_i, fee_schedule, risk_cfg,
                    subpath="no_inv_craft", use_optimal_settlement=use_optimal_settlement, gold_multiplier=gold_multiplier
                )
                if est is not None and est[0] > 0:
                    for b in range(sub3_batches):
                        batch_candidates.append(
                            BatchCandidate(
                                candidate_id=f"s3:{rec.id}:{b}",
                                recipe_id=rec.id,
                                subpath="no_inv_craft",
                                batch_index=b,
                                expected_profit_ex=est[0],
                                capital_hours_ex=max(est[1] * 2.0, 1.0),
                                capital_required_ex=est[1],
                                expected_gold_cost=est[2],
                                worst_node_gold=est[3],
                                settlement_asset_id=est[4],
                                payload=(rec, in_i, out_i),
                            )
                        )

        # Also check if any inventory acquired via Method #3 can now be profitably sold back to reserve
        if use_inventory_paths:
            for aid in list(inventory.keys()):
                qty = inventory[aid]
                if qty <= 0:
                    continue
                a_i = panel.asset_index.get(aid)
                if a_i is None or not math.isfinite(panel.prices[obs, a_i]):
                    continue
                cur_basket_px = float(panel.prices[obs, a_i]) / float(panel.basket_index[obs])
                avg_cost = inv_avg_cost_basket.get(aid, cur_basket_px)
                # Take profit once output appreciates >= +6% in real basket terms
                if cur_basket_px >= avg_cost * 1.06 and math.isfinite(panel.prices[exec_idx, a_i]):
                    sell_px_exec = float(panel.prices[exec_idx, a_i])
                    v_a = float(panel.vol_ex[exec_idx, a_i]) if math.isfinite(panel.vol_ex[exec_idx, a_i]) else 0.0
                    slip_a = _slippage_frac(risk_cfg, float(panel.hourly_vol[exec_idx, a_i]), qty * sell_px_exec, v_a)
                    rev_ex = qty * sell_px_exec * (1.0 - slip_a)
                    _, _, g_exit = choose_optimal_settlement(panel, exec_idx, rev_ex, fee_schedule, gold_multiplier)
                    if gold_state.free_gold >= g_exit:
                        add_ex_pnl(exec_idx, rev_ex)
                        gold_state.balance = max(0.0, gold_state.balance - g_exit)
                        total_gold_spent += g_exit
                        inventory[aid] = 0

        if not batch_candidates:
            regime_hours[controller.regime.value] += 1
            continue

        # Select batches: either legacy ROI ranking (S0/S1a) OR Method #17/#18/#19 greedy scheduler (S1b/S1c)
        if use_gold_scheduler:
            selected, reg_now, _ = greedy_batch_schedule(
                batch_candidates,
                available_capital_ex=max_cap_this_hour,
                gold_state=gold_state,
                controller=controller,
                divine_price_ex=div_px,
                max_selected_batches=8,
            )
            regime_hours[reg_now.value] += 1
        else:
            # Legacy ranking: sort purely by expected_profit_ex / capital_required_ex, ignoring gold efficiency
            batch_candidates.sort(
                key=lambda c: (-(c.expected_profit_ex / max(c.capital_required_ex, 1e-6)), c.candidate_id)
            )
            selected = []
            rem_cap = max_cap_this_hour
            rem_gold = gold_state.balance
            for cand in batch_candidates:
                if len(selected) >= 3:
                    break
                if cand.capital_required_ex > rem_cap:
                    continue
                if cand.worst_node_gold > rem_gold:
                    continue
                selected.append(cand)
                rem_cap -= cand.capital_required_ex
                rem_gold -= cand.expected_gold_cost
            regime_hours[controller.regime.value] += 1

        if not selected:
            if any(c.worst_node_gold > gold_state.free_gold for c in batch_candidates):
                gold_blocked_hours += 1
            continue

        # Execute selected batches strictly at B_{t+delay_hours} (exec_idx) under 3-branch simulation
        for cand in selected:
            rec, in_i, out_i = cand.payload  # type: ignore[misc]
            p_in_exec = panel.prices[exec_idx, in_i]
            p_out_exec = panel.prices[exec_idx, out_i]
            if not (math.isfinite(p_in_exec) and math.isfinite(p_out_exec) and p_in_exec > 0 and p_out_exec > 0):
                continue

            v_in_e = float(panel.vol_ex[exec_idx, in_i]) if math.isfinite(panel.vol_ex[exec_idx, in_i]) else 0.0
            v_out_e = float(panel.vol_ex[exec_idx, out_i]) if math.isfinite(panel.vol_ex[exec_idx, out_i]) else 0.0
            hvol_in_e = float(panel.hourly_vol[exec_idx, in_i])
            hvol_out_e = float(panel.hourly_vol[exec_idx, out_i])

            in_notional_e = float(p_in_exec) * rec.input_qty
            out_notional_e = float(p_out_exec) * rec.output_qty
            slip_in_e = _slippage_frac(risk_cfg, hvol_in_e, in_notional_e, v_in_e)
            slip_out_e = _slippage_frac(risk_cfg, hvol_out_e, out_notional_e, v_out_e)

            if cand.subpath == "neg_spread_substitute":
                # Buy output into inventory using reserve capital
                buy_cost_e = out_notional_e * (1.0 + slip_out_e)
                buy_g = fee_schedule.leg_gold_cost(
                    pay_asset_id="exalted",
                    pay_qty=buy_cost_e,
                    pay_category="currency",
                    pay_price_ex=1.0,
                    receive_asset_id=rec.output_asset_id,
                    receive_qty=rec.output_qty,
                    receive_category=rec.output_category,
                    receive_price_ex=float(p_out_exec),
                    multiplier=gold_multiplier,
                )
                if gold_state.balance < buy_g or current_liquid_ex(exec_idx) < buy_cost_e:
                    continue
                add_ex_pnl(exec_idx, -buy_cost_e)
                gold_state.balance = max(0.0, gold_state.balance - buy_g)
                total_gold_spent += buy_g
                prev_q = inventory.get(rec.output_asset_id, 0)
                new_q = prev_q + rec.output_qty
                unit_basket_cost = (buy_cost_e / rec.output_qty) / float(panel.basket_index[exec_idx])
                prev_cost = inv_avg_cost_basket.get(rec.output_asset_id, unit_basket_cost)
                inv_avg_cost_basket[rec.output_asset_id] = (prev_q * prev_cost + rec.output_qty * unit_basket_cost) / new_q
                inventory[rec.output_asset_id] = new_q
                subpath_counts["neg_spread_substitute"] += 1
                continue

            exec_buy_cost = in_notional_e * (1.0 + slip_in_e)
            exec_sell_rev = out_notional_e * (1.0 - slip_out_e)

            if use_optimal_settlement:
                _, _, sell_g = choose_optimal_settlement(panel, exec_idx, exec_sell_rev, fee_schedule, gold_multiplier)
            else:
                sell_g = fee_schedule.leg_gold_cost(
                    pay_asset_id=rec.output_asset_id,
                    pay_qty=rec.output_qty,
                    pay_category=rec.output_category,
                    pay_price_ex=float(p_out_exec),
                    receive_asset_id="exalted",
                    receive_qty=exec_sell_rev,
                    receive_category="currency",
                    receive_price_ex=1.0,
                    multiplier=gold_multiplier,
                )

            if cand.subpath == "inv_input_craft":
                if inventory.get(rec.input_asset_id, 0) < rec.input_qty or gold_state.balance < sell_g:
                    continue
                inventory[rec.input_asset_id] -= rec.input_qty
                add_ex_pnl(exec_idx, exec_sell_rev)
                gold_state.balance = max(0.0, gold_state.balance - sell_g)
                total_gold_spent += sell_g
                # Trade ROI vs input spot value
                roi = (exec_sell_rev - in_notional_e) / max(in_notional_e, 1e-9)
                trade_rois.append(roi)
                subpath_counts["inv_input_craft"] += 1
                continue

            buy_g = fee_schedule.leg_gold_cost(
                pay_asset_id="exalted",
                pay_qty=exec_buy_cost,
                pay_category="currency",
                pay_price_ex=1.0,
                receive_asset_id=rec.input_asset_id,
                receive_qty=rec.input_qty,
                receive_category=rec.input_category,
                receive_price_ex=float(p_in_exec),
                multiplier=gold_multiplier,
            )

            if cand.subpath == "inv_output_sell_first":
                if inventory.get(rec.output_asset_id, 0) < rec.output_qty or gold_state.balance < (buy_g + sell_g):
                    continue
                # Sell existing output immediately & buy inputs to replenish (keep inventory flat, capture net spread)
                net_pnl = exec_sell_rev - exec_buy_cost
                add_ex_pnl(exec_idx, net_pnl)
                gold_state.balance = max(0.0, gold_state.balance - (buy_g + sell_g))
                total_gold_spent += (buy_g + sell_g)
                trade_rois.append(net_pnl / max(exec_buy_cost, 1e-9))
                subpath_counts["inv_output_sell_first"] += 1
                continue

            # Subpath 3: no inventory -> 3-branch execution simulation (full / partial+orphan / zero fill)
            bottleneck_vol_e = min(v_in_e, v_out_e) if (v_in_e > 0 and v_out_e > 0) else max(v_in_e, v_out_e)
            _, bcfg = _liquidity_branch_cfg(risk_cfg, bottleneck_vol_e)
            w_full = float(bcfg["full_fill_prob"])
            w_part = float(bcfg["partial_fill_prob"])
            w_zero = float(bcfg["zero_fill_prob"])
            p_ratio = float(bcfg["partial_fill_ratio"])
            extra_orphan_slip = float(bcfg["orphan_unwind_extra_slippage_bps"]) / 10_000.0

            full_pnl = exec_sell_rev - exec_buy_cost
            orphan_qty = max(1, int(math.floor(rec.input_qty * p_ratio))) if rec.input_qty > 1 else 0
            orphan_cost = orphan_qty * float(p_in_exec) * (1.0 + slip_in_e)
            orphan_rev = orphan_qty * float(p_in_exec) * max(0.1, 1.0 - slip_in_e - extra_orphan_slip)
            part_pnl = orphan_rev - orphan_cost
            if use_optimal_settlement:
                _, _, part_exit_g = choose_optimal_settlement(panel, exec_idx, orphan_rev, fee_schedule, gold_multiplier)
            else:
                part_exit_g = fee_schedule.leg_gold_cost(
                    pay_asset_id=rec.input_asset_id,
                    pay_qty=orphan_qty,
                    pay_category=rec.input_category,
                    pay_price_ex=float(p_in_exec),
                    receive_asset_id="exalted",
                    receive_qty=orphan_rev,
                    receive_category="currency",
                    receive_price_ex=1.0,
                    multiplier=gold_multiplier,
                )

            exp_pnl = w_full * full_pnl + w_part * part_pnl
            exp_gold = w_full * (buy_g + sell_g) + w_part * (buy_g + part_exit_g) + w_zero * buy_g
            worst_g = max(buy_g + sell_g, buy_g + part_exit_g)
            if gold_state.balance < worst_g or current_liquid_ex(exec_idx) < exec_buy_cost * 0.25:
                continue

            add_ex_pnl(exec_idx, exp_pnl)
            gold_state.balance = max(0.0, gold_state.balance - exp_gold)
            total_gold_spent += exp_gold
            trade_rois.append(exp_pnl / max(exec_buy_cost, 1e-9))
            subpath_counts["no_inv_craft"] += 1

        # Record real basket equity curve (liquid reserve + mark-to-market inventory)
        cur_real_eq = (current_liquid_ex(exec_idx) / float(panel.basket_index[exec_idx])) + mark_inventory_basket(exec_idx)
        real_equity_curve.append(cur_real_eq)

    # Final mark-to-market in both real basket units and nominal Ex
    end_idx = n_t - 1
    end_basket_px = float(panel.basket_index[end_idx])
    final_basket_units = (current_liquid_ex(end_idx) / end_basket_px) + mark_inventory_basket(end_idx)
    final_ex = final_basket_units * end_basket_px

    real_roi = (final_basket_units - init_basket_units) / max(init_basket_units, 1e-9)
    nominal_roi = (final_ex - initial_capital_ex) / max(initial_capital_ex, 1e-9)

    eq = np.array(real_equity_curve, dtype=np.float64)
    peaks = np.maximum.accumulate(eq)
    dd = np.where(peaks > 0, (peaks - eq) / peaks, 0.0)
    max_dd = float(np.max(dd)) if dd.size > 0 else 0.0

    rois_arr = np.array(trade_rois, dtype=np.float64) if trade_rois else np.array([], dtype=np.float64)
    wins = int(np.sum(rois_arr > 0)) if rois_arr.size > 0 else 0

    real_gain_units = final_basket_units - init_basket_units
    gain_per_100k_gold = (real_gain_units / (total_gold_spent / 100_000.0)) if total_gold_spent > 0 else 0.0

    return Stage1RunSummary(
        league=panel.league,
        slug=panel.slug,
        variant=variant,
        gold_scenario=gold_scenario,
        trades_executed=sum(subpath_counts.values()),
        subpath_counts=subpath_counts,
        gold_blocked_hours=gold_blocked_hours,
        regime_hours=regime_hours,
        initial_basket_units=round(init_basket_units, 2),
        final_basket_units=round(final_basket_units, 2),
        real_basket_roi=round(real_roi, 4),
        nominal_ex_roi=round(nominal_roi, 4),
        total_gold_spent=int(round(total_gold_spent)),
        final_gold_balance=int(round(gold_state.balance)),
        real_basket_gain_per_100k_gold=round(gain_per_100k_gold, 3),
        win_rate=round(wins / len(trade_rois), 4) if trade_rois else 0.0,
        mean_trade_roi=round(float(np.mean(rois_arr)), 4) if rois_arr.size > 0 else 0.0,
        max_drawdown_real=round(max_dd, 4),
    )
