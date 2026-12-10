"""Unit tests for Stage 0 gold fee model (#16), recipe resolver, and anti-lookahead simulator (#25/#26/#27)."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pytest

from pot_research.baseline import generate_recipe_baseline_decisions
from pot_research.gold_fees import GoldFeeSchedule, legacy_wear_gold_cost
from pot_research.recipes import resolve_legacy_pot_prefix_recipes, resolve_verified_deterministic_recipes
from pot_research.simulator import LeagueMarketPanel, TradeDecision, evaluate_decision_stream, simulate_trade_decision

REPO_ROOT = Path(__file__).resolve().parents[2]
GOLD_CFG = REPO_ROOT / "config/domain/gold_fee_schedule.v1.json"
RECIPE_CFG = REPO_ROOT / "config/domain/recipes.v1.json"
RISK_CFG_PATH = REPO_ROOT / "config/domain/risk_limits.v1.json"


def _synthetic_panel(n_hours: int = 12) -> LeagueMarketPanel:
    t0 = datetime(2026, 9, 5, 0, 0, tzinfo=timezone.utc)
    hours = [t0 + timedelta(hours=i) for i in range(n_hours)]
    asset_ids = ["breach-splinter", "breachstone", "chaos", "divine", "exalted"]
    asset_names = ["Breach Splinter", "Breachstone", "Chaos Orb", "Divine Orb", "Exalted Orb"]
    asset_categories = ["fragments", "fragments", "currency", "currency", "currency"]
    asset_index = {aid: i for i, aid in enumerate(asset_ids)}

    prices = np.zeros((n_hours, len(asset_ids)), dtype=np.float64)
    quantities = np.full((n_hours, len(asset_ids)), 5000.0, dtype=np.float64)

    prices[:, 0] = 0.35  # Breach Splinter
    prices[:, 1] = 145.0  # Breachstone (> 300 * 0.35 = 105 Ex)
    prices[:, 2] = 14.0  # Chaos
    prices[:, 3] = 200.0  # Divine
    prices[:, 4] = 1.0  # Exalted

    vol_ex = prices * quantities
    hourly_vol = np.full_like(prices, 0.03)
    basket = np.ones(n_hours, dtype=np.float64)
    records = [
        {"asset_id": aid, "asset_name": name, "category": cat}
        for aid, name, cat in zip(asset_ids, asset_names, asset_categories)
    ]
    return LeagueMarketPanel(
        league="Synthetic",
        slug="synthetic",
        hours=hours,
        asset_ids=asset_ids,
        asset_names=asset_names,
        asset_categories=asset_categories,
        asset_index=asset_index,
        prices=prices,
        quantities=quantities,
        vol_ex=vol_ex,
        hourly_vol=hourly_vol,
        basket_index=basket,
        assets_records=records,
    )


def test_asymmetric_receive_side_gold_pricing() -> None:
    schedule = GoldFeeSchedule.from_file(GOLD_CFG)
    # Buying 300 Breach Splinters (105 Ex) -> receive 300 units @ 25g = 7500 gold
    buy_splinters_gold = schedule.leg_gold_cost(
        pay_asset_id="exalted",
        pay_qty=105,
        pay_category="currency",
        pay_price_ex=1.0,
        receive_asset_id="breach-splinter",
        receive_qty=300,
        receive_category="fragments",
        receive_price_ex=0.35,
    )
    # Buying 1 Divine (200 Ex) -> receive 1 unit @ 600g = 600 gold (despite 2x higher Ex value!)
    buy_divine_gold = schedule.leg_gold_cost(
        pay_asset_id="exalted",
        pay_qty=200,
        pay_category="currency",
        pay_price_ex=1.0,
        receive_asset_id="divine",
        receive_qty=1,
        receive_category="currency",
        receive_price_ex=200.0,
    )
    # Selling 1 Divine for 200 Exalted -> receive 200 Exalted @ 120g = 24,000 gold (Exalted Gold Trap!)
    sell_divine_for_ex_gold = schedule.leg_gold_cost(
        pay_asset_id="divine",
        pay_qty=1,
        pay_category="currency",
        pay_price_ex=200.0,
        receive_asset_id="exalted",
        receive_qty=200,
        receive_category="currency",
        receive_price_ex=1.0,
    )
    assert buy_splinters_gold == 7500
    assert buy_divine_gold == 600
    assert sell_divine_for_ex_gold == 24000
    assert sell_divine_for_ex_gold > buy_divine_gold * 20
    assert legacy_wear_gold_cost(105.0, 4) > 0


def test_recipe_resolver_distinguishes_verified_vs_legacy_prefix() -> None:
    assets = [
        {"asset_id": "breach-splinter", "asset_name": "Breach Splinter", "category": "fragments"},
        {"asset_id": "breachstone", "asset_name": "Breachstone", "category": "fragments"},
        {"asset_id": "diluted-liquid-ire", "asset_name": "Diluted Liquid Ire", "category": "delirium"},
        {"asset_id": "diluted-liquid-guilt", "asset_name": "Diluted Liquid Guilt", "category": "delirium"},
        {"asset_id": "lesser-essence-of-haste", "asset_name": "Lesser Essence of Haste", "category": "essences"},
        {"asset_id": "essence-of-haste", "asset_name": "Essence of Haste", "category": "essences"},
    ]
    verified = resolve_verified_deterministic_recipes(RECIPE_CFG, assets)
    legacy = resolve_legacy_pot_prefix_recipes(assets)

    verified_ids = {r.id for r in verified}
    assert "splinter:breach-300-to-1" in verified_ids
    assert "delirium:ire-to-guilt" in verified_ids
    # Essences must NOT be in verified deterministic recipes
    assert not any("essence" in r.input_asset_id for r in verified)

    # Legacy heuristic misses splinters & liquid emotions, and misclassifies essences
    assert not any("breach" in r.input_asset_id for r in legacy)
    assert any(r.verified == "legacy_probabilistic_misclassified" for r in legacy)


def test_strict_no_lookahead_and_three_branch_execution() -> None:
    import json

    risk_cfg = json.loads(RISK_CFG_PATH.read_text(encoding="utf-8"))
    schedule = GoldFeeSchedule.from_file(GOLD_CFG)
    panel_a = _synthetic_panel(10)
    panel_b = _synthetic_panel(10)

    # Mutate future bar t+1 dramatically in panel_b; decision generated at t=2 (using obs=1) MUST be identical
    panel_b.prices[3:, 1] = 10.0  # Crash breachstone after decision bar t=2

    recipes = resolve_verified_deterministic_recipes(RECIPE_CFG, panel_a.assets_records)
    dec_a = [d for d in generate_recipe_baseline_decisions(panel_a, recipes, risk_cfg) if d.decision_idx == 2]
    dec_b = [d for d in generate_recipe_baseline_decisions(panel_b, recipes, risk_cfg) if d.decision_idx == 2]
    assert len(dec_a) == 1
    assert dec_a == dec_b

    # Simulate at delay=1 -> executes at bar 3 (B_{t+1}), where panel_b crashed!
    res_a = simulate_trade_decision(panel_a, dec_a[0], schedule, risk_cfg, delay_hours=1)
    res_b = simulate_trade_decision(panel_b, dec_b[0], schedule, risk_cfg, delay_hours=1)
    assert res_a.entry_idx == 3
    assert res_a.full_fill.pnl_ex > 0
    assert res_b.full_fill.pnl_ex < 0
    # Zero fill still loses upfront buy_gold (no refund!)
    assert res_a.zero_fill.pnl_ex == 0.0
    assert res_a.zero_fill.gold_spent == 7500


def test_gold_constrained_account_blocks_when_exhausted() -> None:
    import json

    risk_cfg = json.loads(RISK_CFG_PATH.read_text(encoding="utf-8"))
    schedule = GoldFeeSchedule.from_file(GOLD_CFG)
    panel = _synthetic_panel(20)
    recipes = resolve_verified_deterministic_recipes(RECIPE_CFG, panel.assets_records)
    decisions = generate_recipe_baseline_decisions(panel, recipes, risk_cfg)

    abundant, _ = evaluate_decision_stream(
        panel, decisions, schedule, risk_cfg, strategy_name="test", account_profile="gold_abundant", delay_hours=1
    )
    constrained, _ = evaluate_decision_stream(
        panel, decisions, schedule, risk_cfg, strategy_name="test", account_profile="gold_constrained", delay_hours=1
    )
    assert abundant.trades_executed > constrained.trades_executed
    assert constrained.trades_blocked_by_gold > 0
    assert constrained.gold_exhausted_hour_idx is not None
