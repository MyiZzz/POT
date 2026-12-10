"""Unit tests for Stage 1 Methods #17, #18, #19 (gold scheduler) and #1/#3 (inventory & substitution)."""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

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
from pot_research.recipes import resolve_verified_deterministic_recipes
from pot_research.simulator import LeagueMarketPanel
from pot_research.stage1_engine import choose_optimal_settlement, run_stage1_variant

REPO_ROOT = Path(__file__).resolve().parents[2]
GOLD_CFG = REPO_ROOT / "config/domain/gold_fee_schedule.v1.json"
RECIPE_CFG = REPO_ROOT / "config/domain/recipes.v1.json"
RISK_CFG_PATH = REPO_ROOT / "config/domain/risk_limits.v1.json"


def test_hysteresis_regime_prevents_boundary_chatter() -> None:
    cfg = GoldSchedulerConfig(
        abundant_exit_coverage=3.0,
        abundant_enter_coverage=4.5,
        tight_enter_coverage=1.2,
        tight_exit_coverage=2.0,
        abundant_min_gold=100_000.0,
        tight_max_gold=30_000.0,
    )
    ctrl = GoldRegimeController(cfg, initial_gold=200_000.0)
    assert ctrl.regime == GoldRegime.ABUNDANT

    # Drop below abundant_exit -> TRANSITION
    reg, lam = ctrl.update(free_gold=80_000.0, short_term_candidate_demand=30_000.0, divine_price_ex=200.0)
    assert reg == GoldRegime.TRANSITION
    assert lam > 0.0

    # Slight bounce back to coverage=3.5 (< 4.5 enter) must STAY in TRANSITION (hysteresis)
    reg2, _ = ctrl.update(free_gold=105_000.0, short_term_candidate_demand=30_000.0, divine_price_ex=200.0)
    assert reg2 == GoldRegime.TRANSITION

    # Drop into TIGHT -> full mapping shadow price
    reg3, lam_tight = ctrl.update(free_gold=20_000.0, short_term_candidate_demand=30_000.0, divine_price_ex=200.0)
    assert reg3 == GoldRegime.TIGHT
    assert lam_tight > lam


def test_greedy_batch_scheduler_switches_from_capital_to_gold_efficiency() -> None:
    cfg = GoldSchedulerConfig()
    # Candidate A: high A/K (capital efficiency), terrible gold efficiency (heavy splinter buying)
    cand_heavy_gold = BatchCandidate(
        candidate_id="heavy_gold",
        recipe_id="splinter",
        subpath="no_inv_craft",
        batch_index=0,
        expected_profit_ex=20.0,
        capital_hours_ex=100.0,
        capital_required_ex=50.0,
        expected_gold_cost=25_000.0,
        worst_node_gold=25_000.0,
        settlement_asset_id="divine",
    )
    # Candidate B: slightly lower A/K, 20x better A/F (gold efficiency)
    cand_light_gold = BatchCandidate(
        candidate_id="light_gold",
        recipe_id="high_tier_rune",
        subpath="no_inv_craft",
        batch_index=0,
        expected_profit_ex=15.0,
        capital_hours_ex=120.0,
        capital_required_ex=60.0,
        expected_gold_cost=1_000.0,
        worst_node_gold=1_000.0,
        settlement_asset_id="divine",
    )

    # In ABUNDANT regime: picks heavy_gold first (higher A/K = 0.20 vs 0.125)
    ctrl_abundant = GoldRegimeController(cfg, initial_gold=500_000.0)
    sel_abundant, reg_a, _ = greedy_batch_schedule(
        [cand_heavy_gold, cand_light_gold],
        available_capital_ex=70.0,
        gold_state=GoldState(balance=500_000.0, buffer=10_000.0),
        controller=ctrl_abundant,
        divine_price_ex=200.0,
        max_selected_batches=1,
    )
    assert reg_a == GoldRegime.ABUNDANT
    assert sel_abundant[0].candidate_id == "heavy_gold"

    # In TIGHT regime: picks light_gold (higher A/F AND clears lambda * F gate, while heavy_gold fails shadow gate)
    ctrl_tight = GoldRegimeController(cfg, initial_gold=35_000.0)
    sel_tight, reg_t, _ = greedy_batch_schedule(
        [cand_heavy_gold, cand_light_gold],
        available_capital_ex=70.0,
        gold_state=GoldState(balance=35_000.0, buffer=5_000.0),
        controller=ctrl_tight,
        divine_price_ex=200.0,
        max_selected_batches=1,
    )
    assert reg_t == GoldRegime.TIGHT
    assert sel_tight[0].candidate_id == "light_gold"


def test_stage1_basket_reserve_and_negative_spread_substitution() -> None:
    risk_cfg = json.loads(RISK_CFG_PATH.read_text(encoding="utf-8"))
    schedule = GoldFeeSchedule.from_file(GOLD_CFG)
    n_hours = 30
    t0 = datetime(2026, 9, 5, 0, 0, tzinfo=timezone.utc)
    hours = [t0 + timedelta(hours=i) for i in range(n_hours)]
    asset_ids = ["breach-splinter", "breachstone", "chaos", "divine", "exalted"]
    asset_names = ["Breach Splinter", "Breachstone", "Chaos Orb", "Divine Orb", "Exalted Orb"]
    asset_categories = ["fragments", "fragments", "currency", "currency", "currency"]
    asset_index = {aid: i for i, aid in enumerate(asset_ids)}

    prices = np.zeros((n_hours, len(asset_ids)), dtype=np.float64)
    quantities = np.full((n_hours, len(asset_ids)), 8000.0, dtype=np.float64)
    # Simulate 3x Exalted inflation over 30 hours; first 10h negative spread (Breachstone cheap), then positive spread!
    infl = np.linspace(1.0, 3.0, n_hours)
    prices[:, 2] = 15.0 * infl
    prices[:, 3] = 200.0 * infl
    prices[:, 4] = 1.0
    prices[:, 0] = 0.40 * infl  # 300 splinters = 120 * infl
    prices[:, 1] = np.where(np.arange(n_hours) < 10, 95.0 * infl, 155.0 * infl)  # Cheap early, expensive later

    basket = infl.copy()
    records = [
        {"asset_id": aid, "asset_name": name, "category": cat}
        for aid, name, cat in zip(asset_ids, asset_names, asset_categories)
    ]
    panel = LeagueMarketPanel(
        league="InflationTest",
        slug="inflation-test",
        hours=hours,
        asset_ids=asset_ids,
        asset_names=asset_names,
        asset_categories=asset_categories,
        asset_index=asset_index,
        prices=prices,
        quantities=quantities,
        vol_ex=prices * quantities,
        hourly_vol=np.full_like(prices, 0.02),
        basket_index=basket,
        assets_records=records,
    )
    recipes = resolve_verified_deterministic_recipes(RECIPE_CFG, records)

    # Optimal settlement for 250 Ex should prefer Divine (600g) over Exalted (30,000g)
    settle_id, _, settle_g = choose_optimal_settlement(panel, 0, 250.0, schedule)
    assert settle_id == "divine"
    assert settle_g < 1500

    s0 = run_stage1_variant(
        panel, recipes, schedule, risk_cfg,
        variant="S0_baseline_verified_ex", gold_scenario="test", initial_gold=150_000.0
    )
    s1c = run_stage1_variant(
        panel, recipes, schedule, risk_cfg,
        variant="S1c_plus_inventory_paths_1_3", gold_scenario="test", initial_gold=150_000.0
    )
    # Under 3x Ex inflation, basket reserve + #1/#3/#17/#18/#19 must crush Ex-cash baseline in real purchasing power
    assert s1c.real_basket_roi > s0.real_basket_roi + 0.30
    assert s1c.subpath_counts["neg_spread_substitute"] > 0
