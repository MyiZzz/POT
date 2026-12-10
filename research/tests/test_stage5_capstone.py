from __future__ import annotations

import numpy as np

from pot_research.stage5_capstone import CVaRMilpCandidate, solve_cvar95_milp_portfolio


def test_cvar95_milp_respects_capital_gold_and_prefers_lower_tail_risk() -> None:
    # Candidate A: high mean (+30 Ex) but severe 5% tail crash (-250 Ex) and heavy gold (10k)
    scen_a = np.full(20, 45.0, dtype=np.float64)
    scen_a[0] = -250.0  # 5% tail blowup
    # Candidate B: solid mean (+24 Ex), tiny downside (-10 Ex), low gold (2k)
    scen_b = np.full(20, 26.0, dtype=np.float64)
    scen_b[0] = -10.0

    dummy_payload = (None, 0, 1, "divine")
    cands = [
        CVaRMilpCandidate("risky_high_gold", 100.0, 10_000.0, 30.0, scen_a, 4, dummy_payload),  # type: ignore[arg-type]
        CVaRMilpCandidate("safe_low_gold", 100.0, 2_000.0, 24.0, scen_b, 4, dummy_payload),  # type: ignore[arg-type]
    ]

    # High CVaR aversion (gamma=1.0) with 12k gold budget -> picks safe_low_gold exclusively
    chosen, ms = solve_cvar95_milp_portfolio(
        cands,
        available_capital_ex=500.0,
        free_gold=12_000.0,
        gamma_cvar=1.0,
        alpha=0.95,
        max_total_batches=6,
    )
    assert ms >= 0.0
    total_cap = sum(c.capital_per_batch_ex * q for c, q in chosen)
    total_gold = sum(c.worst_gold_per_batch * q for c, q in chosen)
    assert total_cap <= 500.0 + 1e-6
    assert total_gold <= 12_000.0 + 1e-6
    picked_ids = {c.recipe_id: q for c, q in chosen}
    assert picked_ids.get("safe_low_gold", 0) == 4
    assert picked_ids.get("risky_high_gold", 0) == 0
