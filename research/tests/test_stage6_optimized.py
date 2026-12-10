from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np

from pot_research.gold_fees import GoldFeeSchedule
from pot_research.recipes import ResolvedRecipe
from pot_research.simulator import LeagueMarketPanel
from pot_research.stage6_optimized import (
    STAGE6_FEATURE_NAMES,
    build_stage6_recipe_dataset,
    conformal_q10_shift,
    simulate_unified_cvar_stress_champion,
    train_stage6_lgbm_v2,
)


def _synth_panel(n_hours: int = 200) -> tuple[LeagueMarketPanel, list[ResolvedRecipe]]:
    t0 = datetime(2026, 5, 1, 0, 0, tzinfo=timezone.utc)
    hours = [t0 + timedelta(hours=i) for i in range(n_hours)]
    aids = ["exalted", "chaos", "divine", "liquid-despair", "concentrated-liquid-fear"]
    prices = np.ones((n_hours, len(aids)), dtype=np.float64)
    vol = np.full((n_hours, len(aids)), 10_000.0, dtype=np.float64)
    for t in range(n_hours):
        prices[t, 1] = 15.0
        prices[t, 2] = 200.0
        prices[t, 3] = 20.0 + 0.8 * np.sin(t / 5.0)
        prices[t, 4] = 85.0 + 1.5 * np.cos(t / 4.0)
    panel = LeagueMarketPanel(
        league="SynthS6",
        slug="synth-s6",
        hours=hours,
        asset_ids=aids,
        asset_names=["Exalted Orb", "Chaos Orb", "Divine Orb", "Liquid Despair", "Concentrated Liquid Fear"],
        asset_categories=["currency", "currency", "currency", "delirium", "delirium"],
        asset_index={a: i for i, a in enumerate(aids)},
        prices=prices,
        quantities=vol / np.maximum(prices, 1.0),
        vol_ex=vol,
        hourly_vol=np.full_like(prices, 0.04),
        basket_index=np.linspace(100.0, 120.0, n_hours),
        assets_records=[],
    )
    recs = [
        ResolvedRecipe(
            id="delirium:despair-to-fear",
            family="delirium_emotion_3to1",
            station="reforging_bench",
            irreversible=True,
            verified="verified_wiki",
            input_asset_id="liquid-despair",
            input_name="Liquid Despair",
            input_category="delirium",
            input_qty=3,
            output_asset_id="concentrated-liquid-fear",
            output_name="Concentrated Liquid Fear",
            output_category="delirium",
            output_qty=1,
            craft_gold_fee=0,
        )
    ]
    return panel, recs


def test_stage6_35_features_bagged_lgbm_conformal_and_unified_cvar_engine() -> None:
    fee = GoldFeeSchedule.from_file(Path("config/domain/gold_fee_schedule.v1.json"))
    risk_cfg = json.loads(Path("config/domain/risk_limits.v1.json").read_text(encoding="utf-8"))
    panel, recs = _synth_panel(220)
    ds = build_stage6_recipe_dataset(panel, recs, fee, risk_cfg)
    assert ds.X.shape[1] == len(STAGE6_FEATURE_NAMES) == 35
    assert ds.X.shape[0] > 100

    # Verify conformal calibration shifts empirical tail toward target 10%
    rng = np.random.default_rng(7)
    y = rng.normal(0.10, 0.08, size=500)
    q10_biased = np.full(500, 0.08)  # way too high
    shift = conformal_q10_shift(y, q10_biased, target_alpha=0.10)
    assert shift < 0.0

    bundle, p50, p10, _, _ = train_stage6_lgbm_v2([ds], ds, seeds=(42, 137), max_rounds=40)
    assert len(bundle.models_q50) == 2
    assert np.all(p10 <= p50 + 1e-12)

    sim = simulate_unified_cvar_stress_champion(
        panel, recs, ds, p50, p10, fee, risk_cfg, variant="S6_smoke", gamma_cvar=0.5, enable_rule24_stress_eos=True
    )
    assert sim.trades_executed > 0
    assert sim.real_basket_roi > 0.0
