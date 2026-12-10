"""Unit tests for Phase 1 (#4 Huber FX) and Stage 3 (#11 Day-Ahead, #2 Prob Recipes, #7 LP, #12 LightGBM)."""

from __future__ import annotations

import json
import math
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np

from pot_research.day_ahead import build_day_ahead_features_for_asset
from pot_research.gold_fees import GoldFeeSchedule
from pot_research.huber_fx import DirectedFXEdge, find_lowest_friction_fx_routes, fit_huber_fx_network
from pot_research.ml_ranker import (
    build_league_recipe_dataset,
    export_lgbm_bundle_artifacts,
    train_quantile_lgbm,
)
from pot_research.probabilistic_recipes import evaluate_probabilistic_batches_mc
from pot_research.recipes import resolve_verified_deterministic_recipes
from pot_research.simulator import LeagueMarketPanel

REPO_ROOT = Path(__file__).resolve().parents[2]
GOLD_CFG = REPO_ROOT / "config/domain/gold_fee_schedule.v1.json"
RECIPE_CFG = REPO_ROOT / "config/domain/recipes.v1.json"
RISK_CFG_PATH = REPO_ROOT / "config/domain/risk_limits.v1.json"


def test_huber_fx_recovers_exact_fair_values_and_flags_outlier_edge() -> None:
    # True prices: exalted=1, chaos=15, divine=200, omen=600
    # Inject one corrupted thin edge: omen -> exalted priced at 1200 (2x outlier!)
    edges = [
        DirectedFXEdge("divine", "exalted", "Divine", "Exalted", "currency", "currency", 200.0, 5_000_000, 200, 1),
        DirectedFXEdge("exalted", "divine", "Exalted", "Divine", "currency", "currency", 1 / 200.0, 5_000_000, 1, 200),
        DirectedFXEdge("chaos", "exalted", "Chaos", "Exalted", "currency", "currency", 15.0, 2_000_000, 15, 1),
        DirectedFXEdge("exalted", "chaos", "Exalted", "Chaos", "currency", "currency", 1 / 15.0, 2_000_000, 1, 15),
        DirectedFXEdge("divine", "chaos", "Divine", "Chaos", "currency", "currency", 200.0 / 15.0, 4_000_000, 200, 15),
        DirectedFXEdge("chaos", "divine", "Chaos", "Divine", "currency", "currency", 15.0 / 200.0, 4_000_000, 15, 200),
        DirectedFXEdge("omen", "divine", "Omen", "Divine", "ritual", "currency", 3.0, 800_000, 600, 200),
        DirectedFXEdge("divine", "omen", "Divine", "Omen", "currency", "ritual", 1 / 3.0, 800_000, 200, 600),
        DirectedFXEdge("omen", "chaos", "Omen", "Chaos", "ritual", "currency", 40.0, 500_000, 600, 15),
        DirectedFXEdge("chaos", "omen", "Chaos", "Omen", "currency", "ritual", 1 / 40.0, 500_000, 15, 600),
        # Outlier thin edge
        DirectedFXEdge("omen", "exalted", "Omen", "Exalted", "ritual", "currency", 1200.0, 500.0, 1200, 1),
        DirectedFXEdge("exalted", "omen", "Exalted", "Omen", "currency", "ritual", 1 / 1200.0, 500.0, 1, 1200),
    ]
    fit = fit_huber_fx_network(edges, "synthetic", anchor_id="exalted", delta=0.05, top_anomalies=3)
    assert math.isclose(fit.fair_prices_ex["divine"], 200.0, rel_tol=0.02)
    assert math.isclose(fit.fair_prices_ex["chaos"], 15.0, rel_tol=0.02)
    assert math.isclose(fit.fair_prices_ex["omen"], 600.0, rel_tol=0.05)
    # Top anomaly must be the corrupted omen <-> exalted edge
    top = fit.top_anomalies[0]
    assert {top.from_id, top.to_id} == {"omen", "exalted"}
    assert abs(top.loo_residual_pct) > 80.0

    # Routing 5 Divine -> Chaos should prefer direct over routing via Exalted (avoids Exalted Gold Trap)
    schedule = GoldFeeSchedule.from_file(GOLD_CFG)
    routes = find_lowest_friction_fx_routes(fit, "divine", "chaos", 5.0, schedule, lambda_ex_per_gold=0.001)
    assert routes[0].path == ["divine", "chaos"]
    ex_route = [r for r in routes if "exalted" in r.path][0]
    assert ex_route.total_gold > routes[0].total_gold * 5


def test_day_ahead_features_are_strictly_causal() -> None:
    n_t = 220
    t0 = datetime(2026, 9, 5, 0, 0, tzinfo=timezone.utc)
    hours = [t0 + timedelta(hours=i) for i in range(n_t)]
    series_a = np.linspace(1.0, 10.0, n_t)
    series_b = series_a.copy()
    # Mutate future target at t=201; features at t=200 (obs=199) MUST be identical
    series_b[201:] = 9999.0

    ts_a, X_a, _ = build_day_ahead_features_for_asset(series_a, hours)
    ts_b, X_b, _ = build_day_ahead_features_for_asset(series_b, hours)
    idx_a = int(np.flatnonzero(ts_a == 200)[0])
    idx_b = int(np.flatnonzero(ts_b == 200)[0])
    assert np.allclose(X_a[idx_a], X_b[idx_b])


def test_probabilistic_recipe_monte_carlo_gating() -> None:
    # Favorable pool: cost 3*1 = 3 Ex/batch, outputs range [1, 2, 4, 8, 12] (mean 5.4 Ex)
    mc_good = evaluate_probabilistic_batches_mc(
        input_unit_cost_ex=1.0,
        output_net_prices_ex=np.array([1.0, 2.0, 4.0, 8.0, 12.0]),
        input_qty=3,
        n_batches=15,
        buy_gold_total=4500,
        sell_gold_per_batch=150,
        mc_draws=600,
    )
    assert mc_good.median_pnl_ex > 0
    assert mc_good.loss_prob < 0.10

    # Unfavorable pool: cost 3*5 = 15 Ex/batch, outputs mostly 2 Ex with one rare 50 Ex jackpot
    mc_bad = evaluate_probabilistic_batches_mc(
        input_unit_cost_ex=5.0,
        output_net_prices_ex=np.array([2.0, 2.0, 2.0, 2.0, 2.0, 2.0, 2.0, 2.0, 2.0, 50.0]),
        input_qty=3,
        n_batches=3,
        buy_gold_total=1500,
        sell_gold_per_batch=150,
        mc_draws=600,
    )
    assert mc_bad.median_pnl_ex < 0
    assert mc_bad.loss_prob > 0.50


def test_lgbm_quantile_pipeline_trains_and_exports_golden_fixtures(tmp_path: Path) -> None:
    risk_cfg = json.loads(RISK_CFG_PATH.read_text(encoding="utf-8"))
    schedule = GoldFeeSchedule.from_file(GOLD_CFG)
    n_t = 120
    t0 = datetime(2026, 9, 5, 0, 0, tzinfo=timezone.utc)
    hours = [t0 + timedelta(hours=i) for i in range(n_t)]
    rng = np.random.default_rng(123)
    asset_ids = ["breach-splinter", "breachstone", "chaos", "divine", "exalted"]
    asset_names = ["Breach Splinter", "Breachstone", "Chaos Orb", "Divine Orb", "Exalted Orb"]
    asset_cats = ["fragments", "fragments", "currency", "currency", "currency"]
    prices = np.zeros((n_t, 5), dtype=np.float64)
    prices[:, 0] = 0.35 + rng.normal(0.0, 0.01, size=n_t)
    prices[:, 1] = 135.0 + rng.normal(0.0, 5.0, size=n_t)
    prices[:, 2] = 15.0
    prices[:, 3] = 200.0
    prices[:, 4] = 1.0
    qty = np.full((n_t, 5), 5000.0, dtype=np.float64)
    records = [
        {"asset_id": aid, "asset_name": nm, "category": ct}
        for aid, nm, ct in zip(asset_ids, asset_names, asset_cats)
    ]
    panel = LeagueMarketPanel(
        league="SynthML",
        slug="synth-ml",
        hours=hours,
        asset_ids=asset_ids,
        asset_names=asset_names,
        asset_categories=asset_cats,
        asset_index={a: i for i, a in enumerate(asset_ids)},
        prices=prices,
        quantities=qty,
        vol_ex=prices * qty,
        hourly_vol=np.full_like(prices, 0.03),
        basket_index=np.ones(n_t, dtype=np.float64),
        assets_records=records,
    )
    recipes = resolve_verified_deterministic_recipes(RECIPE_CFG, records)
    ds = build_league_recipe_dataset(panel, recipes, schedule, risk_cfg)
    assert ds.X.shape[0] > 50
    bundle = train_quantile_lgbm([ds], ds, num_boost_round=25)
    q50, q10 = bundle.predict(ds.X[:10])
    assert q50.shape == (10,)
    assert q10.shape == (10,)

    manifest_path = export_lgbm_bundle_artifacts(bundle, ds, tmp_path / "lgbm_v1", golden_count=10)
    assert manifest_path.exists()
    assert (tmp_path / "lgbm_v1" / "model_q50.json").exists()
    assert (tmp_path / "lgbm_v1" / "golden_fixtures.json").exists()
