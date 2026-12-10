"""Stage 5 Capstone Ablation Engine completing the remaining offline methods:
  - Method #20: Rockafellar-Uryasev CVaR 95% Mixed-Integer Linear Program (scipy.optimize.milp)
                head-to-head vs Method #18+#19 lightweight greedy batch scheduler.
  - Method #1 : Full 3-Subpath Attribution (sell_finished_then_restock vs raw_inv_craft vs no_inv_craft).
  - Method #24: Hard Risk Rule #6 — End-of-Season Perishable Inventory Shrink + Joint Worst-Jump
                Stress-Backsolved Single-Trade Position Cap.
  - Method #25: Champion S3 LightGBM 0h / 1h / 2h / 3h Execution Latency Decay Curve.
"""

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from typing import Any

import numpy as np
from scipy.optimize import Bounds, LinearConstraint, milp

from pot_research.gold_fees import GoldFeeSchedule
from pot_research.gold_scheduler import (
    BatchCandidate,
    GoldRegimeController,
    GoldSchedulerConfig,
    GoldState,
)
from pot_research.ml_ranker import LeagueRecipeDataset, QuantileLGBMBundle, simulate_ml_guided_s1b
from pot_research.recipes import ResolvedRecipe
from pot_research.simulator import LeagueMarketPanel, _liquidity_branch_cfg, _slippage_frac
from pot_research.stage1_engine import (
    Stage1RunSummary,
    _divine_price_at,
    _expected_recipe_batch_obs,
    choose_optimal_settlement,
)


@dataclass(frozen=True)
class CVaRMilpCandidate:
    recipe_id: str
    capital_per_batch_ex: float
    worst_gold_per_batch: float
    expected_profit_per_batch_ex: float
    scenario_pnls_per_batch: np.ndarray  # [S] bootstrap scenario PnLs per 1 batch (Ex)
    max_batches: int
    payload: tuple[ResolvedRecipe, int, int, str]


def solve_cvar95_milp_portfolio(
    candidates: list[CVaRMilpCandidate],
    *,
    available_capital_ex: float,
    free_gold: float,
    gamma_cvar: float = 0.5,
    alpha: float = 0.95,
    max_total_batches: int = 8,
) -> tuple[list[tuple[CVaRMilpCandidate, int]], float]:
    """Method #20: Exact Rockafellar-Uryasev CVaR-alpha Mixed-Integer Linear Program via HiGHS (scipy.optimize.milp).

    Decision variables:
      x_0 .. x_{K-1} : integer batch counts in [0, max_batches_i]
      eta            : VaR auxiliary scalar (unbounded)
      z_0 .. z_{S-1} : tail shortfall variables >= 0

    Maximize:
      sum_i mu_i * x_i - gamma * (eta + (1 / ((1 - alpha) * S)) * sum_s z_s)
    Subject to:
      -sum_i r_{s,i} * x_i - eta - z_s <= 0   for all s in 0..S-1
      sum_i K_i * x_i <= available_capital_ex
      sum_i F_i * x_i <= free_gold
      sum_i x_i       <= max_total_batches
    """
    t0 = time.perf_counter()
    k = len(candidates)
    if k == 0 or available_capital_ex <= 1.0 or free_gold < 100.0:
        return [], 0.0

    s_count = int(candidates[0].scenario_pnls_per_batch.size)
    n_vars = k + 1 + s_count  # [x_0..x_{k-1}, eta, z_0..z_{S-1}]

    # Minimize negative objective
    c = np.zeros(n_vars, dtype=np.float64)
    for i, cand in enumerate(candidates):
        c[i] = -cand.expected_profit_per_batch_ex
    c[k] = gamma_cvar
    c[k + 1 :] = gamma_cvar / max((1.0 - alpha) * s_count, 1e-6)

    # Integrality: 1 for x_i, 0 for eta & z_s
    integrality = np.zeros(n_vars, dtype=np.int8)
    integrality[:k] = 1

    lb = np.zeros(n_vars, dtype=np.float64)
    ub = np.full(n_vars, np.inf, dtype=np.float64)
    for i, cand in enumerate(candidates):
        ub[i] = float(cand.max_batches)
    lb[k] = -1e9  # eta unbounded below

    # Constraints: S CVaR rows + 3 resource rows (capital, worst-node gold, max batches)
    n_rows = s_count + 3
    A = np.zeros((n_rows, n_vars), dtype=np.float64)
    ub_c = np.zeros(n_rows, dtype=np.float64)
    lb_c = np.full(n_rows, -np.inf, dtype=np.float64)

    for s_idx in range(s_count):
        for i, cand in enumerate(candidates):
            A[s_idx, i] = -float(cand.scenario_pnls_per_batch[s_idx])
        A[s_idx, k] = -1.0
        A[s_idx, k + 1 + s_idx] = -1.0
        ub_c[s_idx] = 0.0

    # Capital budget
    for i, cand in enumerate(candidates):
        A[s_count, i] = cand.capital_per_batch_ex
    ub_c[s_count] = available_capital_ex

    # Free-gold hard constraint (#17)
    for i, cand in enumerate(candidates):
        A[s_count + 1, i] = cand.worst_gold_per_batch
    ub_c[s_count + 1] = free_gold

    # Total batches cap
    A[s_count + 2, :k] = 1.0
    ub_c[s_count + 2] = float(max_total_batches)

    res = milp(
        c=c,
        integrality=integrality,
        bounds=Bounds(lb, ub),
        constraints=LinearConstraint(A, lb_c, ub_c),
        options={"time_limit": 0.25},
    )
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    if not res.success or res.x is None:
        return [], elapsed_ms

    chosen: list[tuple[CVaRMilpCandidate, int]] = []
    for i, cand in enumerate(candidates):
        qty = int(round(float(res.x[i])))
        if qty > 0:
            chosen.append((cand, qty))
    return chosen, elapsed_ms


def _scenario_pnls_for_candidate(
    pred_q50: float,
    pred_q10: float,
    cap_req: float,
    full_prob: float,
    part_prob: float,
    orphan_loss_frac: float,
    n_scenarios: int = 20,
) -> np.ndarray:
    """Build deterministic stratified S=20 scenario distribution matching predicted (q50, q10) + 3-branch fill risk."""
    # Implied Gaussian-like left dispersion from (q50 - q10) / 1.2816
    sigma = max(0.02, (pred_q50 - pred_q10) / 1.2816)
    probs = np.linspace(0.025, 0.975, n_scenarios)
    # Normal inverse CDF approximation (Acklam/Beasley-Springer rational approx via numpy quantile grid)
    z_grid = np.array(
        [
            -1.96, -1.44, -1.15, -0.93, -0.76, -0.60, -0.45, -0.32, -0.19, -0.06,
            0.06, 0.19, 0.32, 0.45, 0.60, 0.76, 0.93, 1.15, 1.44, 1.96,
        ],
        dtype=np.float64,
    )
    if n_scenarios != 20:
        z_grid = np.interp(probs, np.linspace(0.025, 0.975, 20), z_grid)

    pnls = np.zeros(n_scenarios, dtype=np.float64)
    n_part = max(1, int(round(part_prob * n_scenarios)))
    n_zero = max(1, int(round(max(0.0, 1.0 - full_prob - part_prob) * n_scenarios)))
    for s in range(n_scenarios):
        if s < n_part:
            # Partial fill with orphan leg unwind loss
            pnls[s] = -cap_req * orphan_loss_frac
        elif s < n_part + n_zero:
            # Zero fill (0 trading PnL)
            pnls[s] = 0.0
        else:
            # Full fill with quantile-calibrated return draw
            pnls[s] = cap_req * (pred_q50 + sigma * z_grid[s])
    return pnls


def simulate_cvar_milp_on_s3(
    panel: LeagueMarketPanel,
    recipes: list[ResolvedRecipe],
    ds: LeagueRecipeDataset,
    bundle: QuantileLGBMBundle,
    fee_schedule: GoldFeeSchedule,
    risk_cfg: dict[str, Any],
    *,
    variant: str,
    gamma_cvar: float = 0.5,
    gold_scenario: str = "mapping_50k_per_day",
    initial_capital_ex: float = 1000.0,
    initial_gold: float = 150_000.0,
    hourly_gold_income: float = 50_000.0 / 24.0,
    min_pred_q50: float = 0.03,
    min_pred_q10: float = -0.06,
    delay_hours: int = 1,
    anomaly_mask: np.ndarray | None = None,
) -> tuple[Stage1RunSummary, float]:
    """Method #20 full-season simulation comparing CVaR-95% MILP vs #18+#19 Greedy on identical S3_lgbm signals."""
    pred_q50_all, pred_q10_all = bundle.predict(ds.X)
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
    solve_times_ms: list[float] = []
    divine_settles = 0
    chaos_settles = 0
    max_part = float(risk_cfg["slippage_model"].get("max_hourly_volume_participation", 0.15))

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

        milp_cands: list[CVaRMilpCandidate] = []
        for r_i, rec, in_i, out_i in indexed:
            if anomaly_mask is not None and (anomaly_mask[obs, in_i] or anomaly_mask[obs, out_i]):
                continue
            pred = pred_lookup.get((t, r_i))
            if pred is None:
                continue
            p50, p10 = pred
            if p50 < min_pred_q50 or p10 < min_pred_q10:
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
            max_b = max(1, min(6, int(math.floor((min(v_in, v_out) * max_part) / max(float(p_in) * rec.input_qty, 1e-6)))))
            _, bcfg = _liquidity_branch_cfg(risk_cfg, min(v_in, v_out))
            scen = _scenario_pnls_for_candidate(
                p50,
                p10,
                cap_req,
                float(bcfg["full_fill_prob"]),
                float(bcfg["partial_fill_prob"]),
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

        chosen, ms = solve_cvar95_milp_portfolio(
            milp_cands,
            available_capital_ex=liquid_ex * 0.25,
            free_gold=free_gold,
            gamma_cvar=gamma_cvar,
            alpha=0.95,
            max_total_batches=8,
        )
        solve_times_ms.append(ms)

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
            chosen_sid, _, sell_g = choose_optimal_settlement(panel, exec_idx, sell_r, fee_schedule)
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
            if chosen_sid == "divine":
                divine_settles += 1
            elif chosen_sid == "chaos":
                chaos_settles += 1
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

    summary = Stage1RunSummary(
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
    mean_ms = float(np.mean(solve_times_ms)) if solve_times_ms else 0.0
    return summary, round(mean_ms, 3)


def simulate_method1_subpaths_and_rule24(
    panel: LeagueMarketPanel,
    recipes: list[ResolvedRecipe],
    ds: LeagueRecipeDataset,
    bundle: QuantileLGBMBundle,
    fee_schedule: GoldFeeSchedule,
    risk_cfg: dict[str, Any],
    *,
    subpath: str,  # "sell_finished_then_restock" | "raw_inv_craft" | "no_inv_craft"
    enable_rule24_stress_and_eos: bool = False,
    gold_scenario: str = "mapping_50k_per_day",
    initial_capital_ex: float = 1000.0,
    initial_gold: float = 150_000.0,
    hourly_gold_income: float = 50_000.0 / 24.0,
    anomaly_mask: np.ndarray | None = None,
) -> Stage1RunSummary:
    """Method #1 3-subpath attribution + Method #24 Rule #6 (stress-backsolved single-trade cap & EOS perishable shrink)."""
    pred_q50_all, pred_q10_all = bundle.predict(ds.X)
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
    divine_settles = 0
    chaos_settles = 0
    max_part = float(risk_cfg["slippage_model"].get("max_hourly_volume_participation", 0.15))

    # Precompute 1h log returns for Method #24 joint worst-jump stress backsolve
    with np.errstate(divide="ignore", invalid="ignore"):
        log_p = np.where(panel.prices > 0, np.log(panel.prices), np.nan)
        ret_1h = np.zeros_like(log_p)
        ret_1h[1:] = np.where(np.isfinite(log_p[1:]) & np.isfinite(log_p[:-1]), log_p[1:] - log_p[:-1], 0.0)

    controller = GoldRegimeController(GoldSchedulerConfig(), initial_gold)
    indexed = [
        (r_i, r, panel.asset_index[r.input_asset_id], panel.asset_index[r.output_asset_id])
        for r_i, r in enumerate(recipes)
        if r.input_asset_id in panel.asset_index and r.output_asset_id in panel.asset_index
    ]

    for t in range(25, n_t - 1):
        obs = t - 1
        exec_idx = t + 1
        gold_balance += hourly_gold_income
        liquid_ex = reserve_basket * float(panel.basket_index[obs])
        days_since = obs / 24.0
        # Method #24 Rule #6: End-of-Season perishable inventory shrink (taper working cap in late league >60d)
        eos_cap_mult = 1.0
        eos_min_q50 = 0.03
        if enable_rule24_stress_and_eos:
            if days_since >= 75.0:
                eos_cap_mult = 0.35
                eos_min_q50 = 0.06
            elif days_since >= 55.0:
                eos_cap_mult = 0.65
                eos_min_q50 = 0.045

        best_choice = None
        best_score = -1e9
        for r_i, rec, in_i, out_i in indexed:
            if anomaly_mask is not None and (anomaly_mask[obs, in_i] or anomaly_mask[obs, out_i]):
                continue
            pred = pred_lookup.get((t, r_i))
            if pred is None:
                continue
            p50, p10 = pred
            if p50 < eos_min_q50 or p10 < -0.06:
                continue
            p_in = panel.prices[obs, in_i]
            p_out = panel.prices[obs, out_i]
            v_in = float(panel.vol_ex[obs, in_i]) if math.isfinite(panel.vol_ex[obs, in_i]) else 0.0
            v_out = float(panel.vol_ex[obs, out_i]) if math.isfinite(panel.vol_ex[obs, out_i]) else 0.0
            if not (math.isfinite(p_in) and math.isfinite(p_out) and p_in > 0 and p_out > 0) or min(v_in, v_out) < 50.0:
                continue

            risk_adj = p50 + 0.40 * min(0.0, p10)
            if risk_adj > best_score:
                best_score = risk_adj
                best_choice = (rec, in_i, out_i, float(p_in), float(p_out), v_in, v_out)

        if best_choice is None:
            eq_curve.append(reserve_basket)
            continue

        rec, in_i, out_i, p_in_obs, p_out_obs, v_in_obs, v_out_obs = best_choice
        unit_cap = p_in_obs * rec.input_qty

        # Method #24 Stress-Backsolved single-trade cap: worst 14d joint adverse jump <= 1.5% equity
        cap_budget = liquid_ex * 0.25 * eos_cap_mult
        if enable_rule24_stress_and_eos and obs >= 48:
            w0 = max(1, obs - 336)
            in_up_99 = float(np.percentile(np.maximum(0.0, ret_1h[w0 : obs + 1, in_i]), 99))
            out_dn_99 = float(np.percentile(np.maximum(0.0, -ret_1h[w0 : obs + 1, out_i]), 99))
            worst_jump_loss_frac = min(0.80, max(0.08, in_up_99 + out_dn_99))
            stress_cap_ex = (liquid_ex * 0.015) / worst_jump_loss_frac
            cap_budget = min(cap_budget, stress_cap_ex)

        max_b_vol = max(1, int(math.floor((min(v_in_obs, v_out_obs) * max_part) / max(unit_cap, 1e-6))))
        max_b_cap = int(math.floor(cap_budget / max(unit_cap, 1e-6)))
        batches = min(6, max_b_vol, max_b_cap)
        if batches < 1:
            eq_curve.append(reserve_basket)
            continue

        p_in_e = panel.prices[exec_idx, in_i]
        p_out_e = panel.prices[exec_idx, out_i]
        if not (math.isfinite(p_in_e) and math.isfinite(p_out_e) and p_in_e > 0 and p_out_e > 0):
            eq_curve.append(reserve_basket)
            continue

        v_in_e = float(panel.vol_ex[exec_idx, in_i]) if math.isfinite(panel.vol_ex[exec_idx, in_i]) else 0.0
        v_out_e = float(panel.vol_ex[exec_idx, out_i]) if math.isfinite(panel.vol_ex[exec_idx, out_i]) else 0.0
        in_not_e = float(p_in_e) * rec.input_qty * batches
        out_not_e = float(p_out_e) * rec.output_qty * batches
        s_in_e = _slippage_frac(risk_cfg, float(panel.hourly_vol[exec_idx, in_i]), in_not_e, v_in_e)
        s_out_e = _slippage_frac(risk_cfg, float(panel.hourly_vol[exec_idx, out_i]), out_not_e, v_out_e)

        _, bcfg_e = _liquidity_branch_cfg(risk_cfg, min(v_in_e, v_out_e) if (v_in_e > 0 and v_out_e > 0) else max(v_in_e, v_out_e))
        w_f = float(bcfg_e["full_fill_prob"])
        w_p = float(bcfg_e["partial_fill_prob"])
        pr = float(bcfg_e["partial_fill_ratio"])
        exo = float(bcfg_e["orphan_unwind_extra_slippage_bps"]) / 10_000.0

        buy_g = fee_schedule.leg_gold_cost(
            pay_asset_id="exalted", pay_qty=in_not_e, pay_category="currency", pay_price_ex=1.0,
            receive_asset_id=rec.input_asset_id, receive_qty=rec.input_qty * batches,
            receive_category=rec.input_category, receive_price_ex=float(p_in_e),
        )
        sell_r = out_not_e * (1.0 - s_out_e)
        chosen_sid, _, sell_g = choose_optimal_settlement(panel, exec_idx, sell_r, fee_schedule)

        if subpath == "raw_inv_craft":
            # Subpath 2: Already own raw materials -> craft & sell output vs baseline of directly selling raw materials!
            # Incremental PnL = sell_output_net - sell_raw_net; Gold = sell_output_gold (NO input purchase gold!)
            raw_alt_rev = in_not_e * (1.0 - s_in_e)
            tot_g = sell_g  # Zero buy-side gold!
            if gold_balance < tot_g:
                eq_curve.append(reserve_basket)
                continue
            exp_pnl = w_f * (sell_r - raw_alt_rev)
            exp_gold = w_f * tot_g
            denom = max(raw_alt_rev, 1e-9)
        elif subpath == "sell_finished_then_restock":
            # Subpath 1: Already own finished output -> sell high first (locks exit at B_{t+1}), then buy raw & craft to restore stock.
            # Lower orphan risk since exit is filled first before committing restock gold!
            buy_c = in_not_e * (1.0 + s_in_e)
            tot_g = buy_g + sell_g
            if gold_balance < tot_g:
                eq_curve.append(reserve_basket)
                continue
            # If exit fills (w_f), restock executes without orphan unwind penalty
            exp_pnl = w_f * (sell_r - buy_c)
            exp_gold = w_f * tot_g
            denom = max(buy_c, 1e-9)
        else:
            # Subpath 3: No inventory -> buy raw, craft, sell output (full 3-branch orphan leg risk)
            buy_c = in_not_e * (1.0 + s_in_e)
            tot_g = buy_g + sell_g
            if gold_balance < tot_g:
                eq_curve.append(reserve_basket)
                continue
            oq = max(1, int(math.floor(rec.input_qty * batches * pr))) if rec.input_qty * batches > 1 else 0
            part_pnl = oq * float(p_in_e) * (max(0.1, 1.0 - s_in_e - exo) - (1.0 + s_in_e))
            exp_pnl = w_f * (sell_r - buy_c) + w_p * part_pnl
            exp_gold = w_f * tot_g + (1.0 - w_f) * buy_g
            denom = max(buy_c, 1e-9)

        reserve_basket = max(0.0, reserve_basket + exp_pnl / float(panel.basket_index[exec_idx]))
        gold_balance = max(0.0, gold_balance - exp_gold)
        total_gold_spent += exp_gold
        trades += 1
        if chosen_sid == "divine":
            divine_settles += 1
        elif chosen_sid == "chaos":
            chaos_settles += 1
        r_tr = exp_pnl / denom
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

    label = f"M1_{subpath}" + ("_plus_rule24_stress_eos" if enable_rule24_stress_and_eos else "")
    return Stage1RunSummary(
        league=panel.league,
        slug=panel.slug,
        variant=label,
        gold_scenario=gold_scenario,
        trades_executed=trades,
        subpath_counts={subpath: trades},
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


def run_champion_latency_decay_curve(
    panel: LeagueMarketPanel,
    recipes: list[ResolvedRecipe],
    ds: LeagueRecipeDataset,
    bundle: QuantileLGBMBundle,
    fee_schedule: GoldFeeSchedule,
    risk_cfg: dict[str, Any],
    *,
    anomaly_mask: np.ndarray | None = None,
    delays: tuple[int, ...] = (0, 1, 2, 3),
) -> list[dict[str, Any]]:
    """Method #25: Evaluate S3_lgbm_strict_tail_gate alpha decay across 0h (ideal) / 1h (true) / 2h / 3h delays."""
    rows: list[dict[str, Any]] = []
    for d in delays:
        sim = simulate_ml_guided_s1b(
            panel,
            recipes,
            ds,
            bundle,
            fee_schedule,
            risk_cfg,
            variant=f"S3_lgbm_delay_{d}h",
            gold_scenario="mapping_50k_per_day",
            q10_tail_weight=0.40,
            min_pred_q50=0.03,
            min_pred_q10=-0.06,
            delay_hours=d,
            anomaly_mask=anomaly_mask,
        )
        rows.append(
            {
                "league": panel.league,
                "delay_hours": d,
                "trades": sim.trades_executed,
                "real_basket_roi": sim.real_basket_roi,
                "real_gain_per_100k_gold": sim.real_basket_gain_per_100k_gold,
                "win_rate": sim.win_rate,
                "mean_trade_roi": sim.mean_trade_roi,
                "max_drawdown_real": sim.max_drawdown_real,
            }
        )
    return rows
