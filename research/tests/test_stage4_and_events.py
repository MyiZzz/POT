from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np

from pot_research.event_nlp import extract_market_event_from_text
from pot_research.gold_fees import GoldFeeSchedule
from pot_research.ml_ranker import build_league_recipe_dataset
from pot_research.recipes import ResolvedRecipe
from pot_research.simulator import LeagueMarketPanel
from pot_research.stage4_deep_models import build_stage4_deep_dataset


def _make_panel(n_hours: int = 220, mutate_future_t: int | None = None) -> tuple[LeagueMarketPanel, list[ResolvedRecipe]]:
    t0 = datetime(2026, 5, 1, 0, 0, tzinfo=timezone.utc)
    hours = [t0 + timedelta(hours=i) for i in range(n_hours)]
    asset_ids = ["exalted", "chaos", "divine", "liquid-despair", "concentrated-liquid-fear", "concentrated-liquid-suffering"]
    prices = np.ones((n_hours, len(asset_ids)), dtype=np.float64)
    vol = np.full((n_hours, len(asset_ids)), 10_000.0, dtype=np.float64)
    for t in range(n_hours):
        prices[t, 1] = 15.0
        prices[t, 2] = 200.0
        prices[t, 3] = 20.0 + 0.5 * np.sin(t / 6.0)
        prices[t, 4] = 80.0 + 1.2 * np.cos(t / 5.0)
        prices[t, 5] = 280.0 + 3.0 * np.sin(t / 7.0)
    if mutate_future_t is not None:
        prices[mutate_future_t:, 3] *= 5.0
        prices[mutate_future_t:, 4] *= 0.2

    panel = LeagueMarketPanel(
        league="Synthetic Stage4",
        slug="synthetic-stage4",
        hours=hours,
        asset_ids=asset_ids,
        asset_names=["Exalted Orb", "Chaos Orb", "Divine Orb", "Liquid Despair", "Concentrated Liquid Fear", "Concentrated Liquid Suffering"],
        asset_categories=["currency", "currency", "currency", "delirium", "delirium", "delirium"],
        asset_index={a: i for i, a in enumerate(asset_ids)},
        prices=prices,
        quantities=vol / np.maximum(prices, 1.0),
        vol_ex=vol,
        hourly_vol=np.full_like(prices, 0.04),
        basket_index=np.full(n_hours, 100.0, dtype=np.float64),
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
        ),
        ResolvedRecipe(
            id="delirium:fear-to-suffering",
            family="delirium_emotion_3to1",
            station="reforging_bench",
            irreversible=True,
            verified="verified_wiki",
            input_asset_id="concentrated-liquid-fear",
            input_name="Concentrated Liquid Fear",
            input_category="delirium",
            input_qty=3,
            output_asset_id="concentrated-liquid-suffering",
            output_name="Concentrated Liquid Suffering",
            output_category="delirium",
            output_qty=1,
            craft_gold_fee=0,
        ),
    ]
    return panel, recs


def test_python_method_21_event_nlp_matches_ts_semantics() -> None:
    ev = extract_market_event_from_text(
        "Hotfix deployed: Reforging Bench gold fee changed for Breach Splinter and Liquid Despair 3:1 recipes.",
        config_dir=Path("config/domain"),
        title="0.5.5c Hotfix",
    )
    assert ev.direction == "rule_change_freeze"
    assert ev.trigger_hard_freeze is True
    assert "splinter:breach-300-to-1" in ev.impacted_recipe_ids
    assert "delirium:despair-to-fear" in ev.impacted_recipe_ids


def test_stage4_sequence_and_graph_tensors_are_strictly_causal() -> None:
    import json

    fee = GoldFeeSchedule.from_file(Path("config/domain/gold_fee_schedule.v1.json"))
    risk_cfg = json.loads(Path("config/domain/risk_limits.v1.json").read_text(encoding="utf-8"))
    cutoff_t = 180
    panel_a, recs = _make_panel(220, mutate_future_t=None)
    panel_b, _ = _make_panel(220, mutate_future_t=cutoff_t)

    b_a = build_league_recipe_dataset(panel_a, recs, fee, risk_cfg)
    b_b = build_league_recipe_dataset(panel_b, recs, fee, risk_cfg)
    d_a = build_stage4_deep_dataset(panel_a, recs, b_a, seq_len=48)
    d_b = build_stage4_deep_dataset(panel_b, recs, b_b, seq_len=48)

    assert d_a.X_seq.shape[1:] == (48, 6)
    assert d_a.X_graph_nbr.shape[1:] == (3, 8)

    # Every row with decision time t <= cutoff_t observes strictly <= cutoff_t - 1, so X_seq & X_graph_nbr MUST match identically!
    mask_a = d_a.t_idx <= cutoff_t
    mask_b = d_b.t_idx <= cutoff_t
    assert np.allclose(d_a.X_seq[mask_a], d_b.X_seq[mask_b], atol=1e-7)
    assert np.allclose(d_a.X_graph_nbr[mask_a], d_b.X_graph_nbr[mask_b], atol=1e-7)
    # Downstream/upstream neighbor link populated (non-zero for Despair->Fear downstream & Fear->Suffering upstream)
    assert float(np.abs(d_a.X_graph_nbr[:, 0, :]).sum()) > 0
    assert float(np.abs(d_a.X_graph_nbr[:, 1, :]).sum()) > 0

    # Also verify Stage 4 trading replay simulator executes end-to-end cleanly
    from pot_research.stage4_deep_models import simulate_predicted_quantiles_on_s1b

    sim = simulate_predicted_quantiles_on_s1b(
        panel_a,
        recs,
        b_a,
        np.full(b_a.X.shape[0], 0.20, dtype=np.float64),
        np.full(b_a.X.shape[0], 0.05, dtype=np.float64),
        fee,
        risk_cfg,
        variant="S4_smoke",
        gold_scenario="mapping_50k_per_day",
    )
    assert sim.trades_executed > 0
    assert sim.real_basket_roi > 0.0
