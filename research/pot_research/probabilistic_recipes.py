"""Method #2: Probabilistic Recipe Crafting (3:1 random reroll pools with Monte Carlo joint distribution).

Evaluates Reforging Bench probabilistic pools (Essences, Breach Catalysts, Soul Cores):
  - Buy 3x cheapest liquid fodder in pool -> receive 1 random output from pool
  - Simulate N-batch joint PnL distribution via vectorized Monte Carlo
  - Gate strictly on median PnL (q50 > 0), loss probability P(loss <= max_loss_prob),
    and tail loss (q10) vs gold/capital ruin limits before executing at B_{t+1}.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

import numpy as np

from pot_research.gold_fees import GoldFeeSchedule
from pot_research.simulator import LeagueMarketPanel, _slippage_frac
from pot_research.stage1_engine import choose_optimal_settlement


@dataclass(frozen=True)
class ProbPoolSpec:
    pool_id: str
    category: str
    input_qty: int
    exclude_prefixes: tuple[str, ...] = ()
    include_substring: str = ""
    min_pool_size: int = 6


PROBABILISTIC_POOLS = [
    ProbPoolSpec(
        pool_id="essences_regular_3to1",
        category="essences",
        input_qty=3,
        exclude_prefixes=("Greater ", "Perfect ", "Lesser "),
        include_substring="Essence of",
        min_pool_size=8,
    ),
    ProbPoolSpec(
        pool_id="breach_catalysts_3to1",
        category="breach",
        input_qty=3,
        exclude_prefixes=("Refined ",),
        include_substring="Catalyst",
        min_pool_size=6,
    ),
    ProbPoolSpec(
        pool_id="soul_cores_3to1",
        category="ultimatum",
        input_qty=3,
        exclude_prefixes=(),
        include_substring="Soul Core",
        min_pool_size=6,
    ),
]


@dataclass(frozen=True)
class MonteCarloEval:
    n_batches: int
    mean_pnl_ex: float
    median_pnl_ex: float
    p10_pnl_ex: float
    loss_prob: float
    total_gold: int


def evaluate_probabilistic_batches_mc(
    input_unit_cost_ex: float,
    output_net_prices_ex: np.ndarray,
    *,
    input_qty: int,
    n_batches: int,
    buy_gold_total: int,
    sell_gold_per_batch: int,
    outcome_probs: np.ndarray | None = None,
    mc_draws: int = 800,
    seed: int = 42,
) -> MonteCarloEval:
    """Vectorized Monte Carlo of N-batch random draws from pool outputs (uniform or rarity-weighted)."""
    rng = np.random.default_rng(seed)
    n_pool = output_net_prices_ex.size
    if outcome_probs is None:
        draws = rng.integers(0, n_pool, size=(mc_draws, n_batches))
    else:
        p = np.asarray(outcome_probs, dtype=np.float64)
        p = p / np.sum(p)
        draws = rng.choice(n_pool, size=(mc_draws, n_batches), replace=True, p=p)
    revenues = np.sum(output_net_prices_ex[draws], axis=1)
    total_cost = input_unit_cost_ex * input_qty * n_batches
    pnls = revenues - total_cost
    return MonteCarloEval(
        n_batches=n_batches,
        mean_pnl_ex=float(np.mean(pnls)),
        median_pnl_ex=float(np.median(pnls)),
        p10_pnl_ex=float(np.percentile(pnls, 10)),
        loss_prob=float(np.mean(pnls < 0.0)),
        total_gold=buy_gold_total + sell_gold_per_batch * n_batches,
    )


@dataclass
class ProbRecipeBacktestSummary:
    league: str
    slug: str
    pool_id: str
    weight_assumption: str
    trades_executed: int
    batches_crafted: int
    mc_gated_skips: int
    real_basket_roi: float
    total_gold_spent: int
    real_gain_per_100k_gold: float
    win_rate: float
    mean_trade_roi: float
    p10_trade_roi: float
    max_drawdown_real: float


def run_probabilistic_recipe_backtest(
    panel: LeagueMarketPanel,
    pool: ProbPoolSpec,
    fee_schedule: GoldFeeSchedule,
    risk_cfg: dict[str, Any],
    *,
    weight_assumption: str = "rarity_weighted",
    initial_capital_ex: float = 1000.0,
    initial_gold: float = 150_000.0,
    hourly_gold_income: float = 50_000.0 / 24.0,
    max_loss_prob: float = 0.35,
    n_batches_target: int = 10,
    stride_hours: int = 6,
    delay_hours: int = 1,
    seed: int = 101,
) -> ProbRecipeBacktestSummary:
    """Backtest Method #2 probabilistic 3:1 rerolling under strict B_{t-1} -> B_{t+1} clock & MC tail gating.

    `weight_assumption`:
      - 'rarity_weighted': realistic PoE2 Reforging Bench drop weights inferred causally from rolling median
        inverse prices (w_i ~ p_i^-0.75), reflecting rarer high-tier Essences/Soul Cores/Catalysts.
      - 'uniform': optimistic equal-weight upper bound (requires #28 empirical drop-table verification).
    """
    pool_idxs = [
        i
        for i, (cat, name) in enumerate(zip(panel.asset_categories, panel.asset_names))
        if cat == pool.category
        and (not pool.include_substring or pool.include_substring in name)
        and not any(name.startswith(pref) for pref in pool.exclude_prefixes)
    ]

    init_basket = initial_capital_ex / float(panel.basket_index[0])
    if len(pool_idxs) < pool.min_pool_size:
        return ProbRecipeBacktestSummary(
            league=panel.league,
            slug=panel.slug,
            pool_id=pool.pool_id,
            weight_assumption=weight_assumption,
            trades_executed=0,
            batches_crafted=0,
            mc_gated_skips=0,
            real_basket_roi=0.0,
            total_gold_spent=0,
            real_gain_per_100k_gold=0.0,
            win_rate=0.0,
            mean_trade_roi=0.0,
            p10_trade_roi=0.0,
            max_drawdown_real=0.0,
        )

    n_t = len(panel.hours)
    reserve_basket = init_basket
    gold_balance = initial_gold
    total_gold_spent = 0.0
    mc_skips = 0
    batches_total = 0
    trade_rois: list[float] = []
    eq_curve: list[float] = [init_basket]
    exec_rng = np.random.default_rng(seed)

    for t in range(25, n_t - delay_hours, stride_hours):
        obs = t - 1
        exec_idx = t + delay_hours
        gold_balance += hourly_gold_income * stride_hours

        # Strictly observe pool prices at B_{t-1}
        valid_obs: list[tuple[float, int, float]] = []
        for idx in pool_idxs:
            p = panel.prices[obs, idx]
            v = panel.vol_ex[obs, idx]
            if math.isfinite(p) and p > 0 and math.isfinite(v) and v >= 30.0:
                valid_obs.append((float(p), idx, float(v)))

        if len(valid_obs) < pool.min_pool_size:
            eq_curve.append(reserve_basket)
            continue

        valid_obs.sort(key=lambda x: x[0])
        fodder_p, fodder_idx, fodder_v = valid_obs[0]
        out_prices_obs = np.array([p * 0.96 for p, _, _ in valid_obs], dtype=np.float64)

        if weight_assumption == "rarity_weighted":
            # Causal prior rarity weights from trailing 7d median prices (<= obs)
            w_start = max(0, obs - 168)
            med_ps = []
            for p_now, idx, _ in valid_obs:
                hist = panel.prices[w_start : obs + 1, idx]
                fin = hist[np.isfinite(hist) & (hist > 0)]
                med_ps.append(float(np.median(fin)) if fin.size > 0 else p_now)
            inv_w = np.power(np.maximum(np.array(med_ps, dtype=np.float64), 1e-3), -0.75)
            probs_obs = inv_w / np.sum(inv_w)
        else:
            probs_obs = np.full(len(valid_obs), 1.0 / len(valid_obs), dtype=np.float64)

        liquid_ex = reserve_basket * float(panel.basket_index[obs])
        batch_cost_obs = fodder_p * pool.input_qty * 1.04
        max_b_cap = int(math.floor((liquid_ex * 0.08) / max(batch_cost_obs, 1e-6)))
        max_b_vol = int(math.floor((fodder_v * 0.10) / max(fodder_p * pool.input_qty, 1e-6)))
        n_b = min(n_batches_target, max_b_cap, max_b_vol)
        if n_b < 3:
            eq_curve.append(reserve_basket)
            continue

        buy_g = fee_schedule.leg_gold_cost(
            pay_asset_id="exalted",
            pay_qty=batch_cost_obs * n_b,
            pay_category="currency",
            pay_price_ex=1.0,
            receive_asset_id=panel.asset_ids[fodder_idx],
            receive_qty=pool.input_qty * n_b,
            receive_category=pool.category,
            receive_price_ex=fodder_p,
        )
        avg_out_ex = float(np.sum(out_prices_obs * probs_obs))
        _, _, sell_g_batch = choose_optimal_settlement(panel, obs, avg_out_ex, fee_schedule)

        mc = evaluate_probabilistic_batches_mc(
            fodder_p * 1.03,
            out_prices_obs,
            input_qty=pool.input_qty,
            n_batches=n_b,
            buy_gold_total=buy_g,
            sell_gold_per_batch=sell_g_batch,
            outcome_probs=probs_obs,
            mc_draws=500,
            seed=t,
        )
        # Strict Method #2 gate: positive median, bounded loss probability, tail loss <= 2% equity, affordable gold
        if (
            mc.median_pnl_ex <= 0.0
            or mc.loss_prob > max_loss_prob
            or mc.p10_pnl_ex < -liquid_ex * 0.02
            or gold_balance < mc.total_gold * 1.25
        ):
            mc_skips += 1
            eq_curve.append(reserve_basket)
            continue

        # Execute strictly at B_{t+1}: buy fodder at exec price, draw n_b real random outputs from pool at exec prices
        p_in_exec = panel.prices[exec_idx, fodder_idx]
        if not (math.isfinite(p_in_exec) and p_in_exec > 0):
            eq_curve.append(reserve_basket)
            continue
        v_in_exec = float(panel.vol_ex[exec_idx, fodder_idx]) if math.isfinite(panel.vol_ex[exec_idx, fodder_idx]) else 0.0
        slip_in = _slippage_frac(risk_cfg, float(panel.hourly_vol[exec_idx, fodder_idx]), float(p_in_exec) * pool.input_qty * n_b, v_in_exec)
        total_buy_ex = float(p_in_exec) * pool.input_qty * n_b * (1.0 + slip_in)

        valid_exec_pairs = [
            (idx, float(probs_obs[k]))
            for k, (_, idx, _) in enumerate(valid_obs)
            if math.isfinite(panel.prices[exec_idx, idx]) and panel.prices[exec_idx, idx] > 0
        ]
        if len(valid_exec_pairs) < pool.min_pool_size:
            eq_curve.append(reserve_basket)
            continue
        ex_idxs = [x[0] for x in valid_exec_pairs]
        ex_p = np.array([x[1] for x in valid_exec_pairs], dtype=np.float64)
        ex_p = ex_p / np.sum(ex_p)
        chosen = exec_rng.choice(ex_idxs, size=n_b, replace=True, p=ex_p)
        total_rev_ex = 0.0
        total_sell_g = 0
        for out_i in chosen:
            p_out_e = float(panel.prices[exec_idx, out_i])
            v_out_e = float(panel.vol_ex[exec_idx, out_i]) if math.isfinite(panel.vol_ex[exec_idx, out_i]) else 0.0
            slip_out = _slippage_frac(risk_cfg, float(panel.hourly_vol[exec_idx, out_i]), p_out_e, v_out_e)
            rev_i = p_out_e * (1.0 - slip_out)
            total_rev_ex += rev_i
            _, _, sg = choose_optimal_settlement(panel, exec_idx, rev_i, fee_schedule)
            total_sell_g += sg

        tot_g = buy_g + total_sell_g
        if gold_balance < tot_g:
            eq_curve.append(reserve_basket)
            continue

        pnl_ex = total_rev_ex - total_buy_ex
        reserve_basket = max(0.0, reserve_basket + pnl_ex / float(panel.basket_index[exec_idx]))
        gold_balance = max(0.0, gold_balance - tot_g)
        total_gold_spent += tot_g
        batches_total += n_b
        trade_rois.append(pnl_ex / max(total_buy_ex, 1e-9))
        eq_curve.append(reserve_basket)

    eq = np.array(eq_curve, dtype=np.float64)
    peaks = np.maximum.accumulate(eq)
    dd = np.where(peaks > 0, (peaks - eq) / peaks, 0.0)
    max_dd = float(np.max(dd)) if dd.size > 0 else 0.0
    rois = np.array(trade_rois, dtype=np.float64) if trade_rois else np.array([], dtype=np.float64)
    wins = int(np.sum(rois > 0)) if rois.size > 0 else 0
    real_roi = (reserve_basket - init_basket) / max(init_basket, 1e-9)
    gain_100k = ((reserve_basket - init_basket) / (total_gold_spent / 100_000.0)) if total_gold_spent > 0 else 0.0

    return ProbRecipeBacktestSummary(
        league=panel.league,
        slug=panel.slug,
        pool_id=pool.pool_id,
        weight_assumption=weight_assumption,
        trades_executed=len(trade_rois),
        batches_crafted=batches_total,
        mc_gated_skips=mc_skips,
        real_basket_roi=round(real_roi, 4),
        total_gold_spent=int(round(total_gold_spent)),
        real_gain_per_100k_gold=round(gain_100k, 3),
        win_rate=round(wins / len(trade_rois), 4) if trade_rois else 0.0,
        mean_trade_roi=round(float(np.mean(rois)), 4) if rois.size > 0 else 0.0,
        p10_trade_roi=round(float(np.percentile(rois, 10)), 4) if rois.size > 0 else 0.0,
        max_drawdown_real=round(max_dd, 4),
    )
