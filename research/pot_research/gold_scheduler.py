"""Stage 1 Gold Constraint & Scheduling Engine: Methods #17, #18, and #19."""

from __future__ import annotations

import math
from dataclasses import dataclass
from enum import Enum
from typing import Callable


class GoldRegime(str, Enum):
    ABUNDANT = "abundant"
    TRANSITION = "transition"
    TIGHT = "tight"


@dataclass
class GoldSchedulerConfig:
    # Method #17: free gold U_t = B_t - L_t - R_t(I) - buffer
    buffer_gold: float = 10_000.0
    buffer_fraction_of_initial: float = 0.05
    price_jump_stress_multiplier: float = 1.20  # Stress test exit-leg receive count under +20% jump

    # Method #18: hysteresis dual-thresholds (on coverage = U_t / candidate_gold_demand)
    abundant_exit_coverage: float = 3.0
    abundant_enter_coverage: float = 4.5
    tight_enter_coverage: float = 1.2
    tight_exit_coverage: float = 2.0
    # Also enforce absolute gold floors so tiny demand spikes don't flip regimes falsely
    abundant_min_gold: float = 120_000.0
    tight_max_gold: float = 40_000.0

    # Mapping opportunity cost: net lost basket purchasing power per hour of pausing trade to farm gold
    # E.g. pausing trade for 1h farms 50,000 reliable gold at opportunity cost of 0.12 basket units/h
    # (1 basket unit = 1 initial-hour Ex equivalent of 50% Div / 30% Chaos / 20% Ex; scaled by basket_index)
    mapping_reliable_gold_per_hour: float = 50_000.0
    mapping_opp_cost_divine_per_hour: float = 0.25  # ~0.25 Div/h opportunity cost of pausing trade to farm gold


@dataclass
class GoldState:
    """Method #17: Node-by-node gold balance ledger."""

    balance: float
    locked: float = 0.0
    exit_reserve: float = 0.0
    buffer: float = 10_000.0

    @property
    def free_gold(self) -> float:
        return max(0.0, self.balance - self.locked - self.exit_reserve - self.buffer)

    def can_survive_nodes(self, node_gold_demands: list[float]) -> bool:
        """Verify free gold stays >= 0 at every intermediate execution node (partial/orphan/jump)."""
        if not node_gold_demands:
            return True
        worst = max(node_gold_demands)
        return self.free_gold >= worst


class GoldRegimeController:
    """Method #18: 3-state hysteresis controller + mapping opportunity-cost shadow price lambda_t."""

    def __init__(self, cfg: GoldSchedulerConfig, initial_gold: float) -> None:
        self.cfg = cfg
        self.regime = GoldRegime.ABUNDANT if initial_gold >= cfg.abundant_min_gold else (
            GoldRegime.TIGHT if initial_gold <= cfg.tight_max_gold else GoldRegime.TRANSITION
        )

    def update(
        self,
        free_gold: float,
        short_term_candidate_demand: float,
        divine_price_ex: float,
    ) -> tuple[GoldRegime, float]:
        """Update regime with hysteresis and return (regime, lambda_ex_per_gold)."""
        demand = max(short_term_candidate_demand, 15_000.0)
        cov = free_gold / demand
        c = self.cfg

        if self.regime == GoldRegime.ABUNDANT:
            if cov < c.abundant_exit_coverage or free_gold < c.abundant_min_gold:
                self.regime = GoldRegime.TIGHT if (cov < c.tight_enter_coverage or free_gold < c.tight_max_gold) else GoldRegime.TRANSITION
        elif self.regime == GoldRegime.TRANSITION:
            if cov >= c.abundant_enter_coverage and free_gold >= c.abundant_min_gold * 1.25:
                self.regime = GoldRegime.ABUNDANT
            elif cov < c.tight_enter_coverage or free_gold < c.tight_max_gold:
                self.regime = GoldRegime.TIGHT
        else:  # TIGHT
            if cov >= c.tight_exit_coverage and free_gold >= c.tight_max_gold * 1.35:
                self.regime = GoldRegime.ABUNDANT if (cov >= c.abundant_enter_coverage and free_gold >= c.abundant_min_gold * 1.25) else GoldRegime.TRANSITION

        # Shadow price lambda_farm in Ex per 1 Gold
        div_ex = max(10.0, divine_price_ex) if math.isfinite(divine_price_ex) and divine_price_ex > 0 else 100.0
        lambda_farm = (c.mapping_opp_cost_divine_per_hour * div_ex) / max(1.0, c.mapping_reliable_gold_per_hour)

        if self.regime == GoldRegime.ABUNDANT:
            return self.regime, 0.0
        if self.regime == GoldRegime.TIGHT:
            return self.regime, lambda_farm

        # Smooth interpolation in TRANSITION zone
        span = max(0.1, c.abundant_enter_coverage - c.tight_enter_coverage)
        frac = min(1.0, max(0.0, (c.abundant_enter_coverage - cov) / span))
        weight = 0.20 + 0.65 * frac
        return self.regime, lambda_farm * weight


@dataclass
class BatchCandidate:
    """One atomic incremental batch unit for Method #19 greedy batch scheduling."""

    candidate_id: str
    recipe_id: str
    subpath: str  # "inv_output_sell_first" | "inv_input_craft" | "no_inv_craft" | "neg_spread_substitute"
    batch_index: int
    expected_profit_ex: float  # A_i: incremental expected net profit (Ex at decision obs)
    capital_hours_ex: float  # K_i: capital_ex * expected_hold_hours
    capital_required_ex: float
    expected_gold_cost: float  # F_i: expected gold spent
    worst_node_gold: float  # Peak gold needed across intermediate nodes (#17)
    settlement_asset_id: str
    payload: object = None


def greedy_batch_schedule(
    candidates: list[BatchCandidate],
    *,
    available_capital_ex: float,
    gold_state: GoldState,
    controller: GoldRegimeController,
    divine_price_ex: float,
    max_selected_batches: int = 12,
    on_batch_commit: Callable[[BatchCandidate], float] | None = None,
) -> tuple[list[BatchCandidate], GoldRegime, float]:
    """Method #19: Dual-metric iterative batch greedy scheduler with live lambda_t re-ranking.

    - ABUNDANT: rank by capital efficiency A_i / K_i, gate A_i > 0
    - TIGHT: rank by gold efficiency A_i / F_i, gate A_i - lambda_t * F_i > 0
    - TRANSITION: rank by (A_i - lambda_t * F_i) / K_i, gate A_i - lambda_t * F_i > 0
    After committing each batch, deduct capital & gold, update regime & lambda_t, and re-rank.
    """
    remaining = list(candidates)
    selected: list[BatchCandidate] = []
    rem_cap = max(0.0, available_capital_ex)
    sim_gold = GoldState(
        balance=gold_state.balance,
        locked=gold_state.locked,
        exit_reserve=gold_state.exit_reserve,
        buffer=gold_state.buffer,
    )

    last_regime = controller.regime
    last_lambda = 0.0

    while remaining and len(selected) < max_selected_batches:
        # Estimate short-term candidate gold demand from top affordable positive-A candidates
        demand = sum(c.expected_gold_cost for c in remaining[:10] if c.expected_profit_ex > 0)
        regime, lam = controller.update(sim_gold.free_gold, demand, divine_price_ex)
        last_regime, last_lambda = regime, lam

        scored: list[tuple[float, BatchCandidate]] = []
        for cand in remaining:
            if cand.capital_required_ex > rem_cap:
                continue
            if not sim_gold.can_survive_nodes([cand.worst_node_gold]):
                continue
            a_i = cand.expected_profit_ex
            k_i = max(cand.capital_hours_ex, 1e-6)
            f_i = max(cand.expected_gold_cost, 1.0)
            net_after_shadow = a_i - lam * f_i

            if regime == GoldRegime.ABUNDANT:
                if a_i <= 0:
                    continue
                score = a_i / k_i
            elif regime == GoldRegime.TIGHT:
                if net_after_shadow <= 0:
                    continue
                score = a_i / f_i
            else:
                if net_after_shadow <= 0:
                    continue
                score = net_after_shadow / k_i

            scored.append((score, cand))

        if not scored:
            break

        scored.sort(key=lambda pair: (-pair[0], pair[1].candidate_id))
        _, best = scored[0]
        selected.append(best)
        remaining.remove(best)

        rem_cap = max(0.0, rem_cap - best.capital_required_ex)
        sim_gold.locked += best.expected_gold_cost
        if on_batch_commit is not None:
            extra_reserve = on_batch_commit(best)
            sim_gold.exit_reserve += max(0.0, extra_reserve)

    return selected, last_regime, last_lambda
