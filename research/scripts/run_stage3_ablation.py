#!/usr/bin/env python3
"""Stage 3 Comprehensive ML & Structural Feature Ablation Study across all 5 historical PoE2 seasons.

Runs:
  1. Method #11: Day-Ahead electricity-style Ridge vs Lasso vs Naive Persistence (log_vol & volatility OOS R^2)
  2. Method #2 : Probabilistic 3:1 Recipes (Essences, Breach Catalysts, Soul Cores) with MC tail gating
  3. Method #7 : Post-Shock Second-Order Transmission (Recipe Bipartite Graph + Jorda Local Projection)
  4. Method #12: Strict Multi-Season Expanding Walk-Forward (#27) LightGBM q50/q10 Quantile Ranker
     - Fold 1: Train [Dawn, Abyssal] -> OOS Test [Fate of the Vaal]
     - Fold 2: Train [Dawn, Abyssal, Fate] -> OOS Test [Runes of Aldur]
     - Fold 3: Train [Dawn, Abyssal, Fate, Runes] -> STRICT BLIND TEST [Forbidden Rites 0.5.5]
     Compares S1b_clean_plus_mad22 (heuristic ranking) vs S3_lgbm_quantile_guided (OOS ML ranking)
     under identical #16 gold fees, #17/#18/#19 scheduler, and #26 B_{t-1} -> B_{t+1} 3-branch execution!
  5. Exports production-ready JSON tree models + manifest + 50 golden fixtures under artifacts/models/stage3_lgbm_v1/.
"""

from __future__ import annotations

import dataclasses
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from pot_research.day_ahead import evaluate_day_ahead_models_on_panel
from pot_research.gold_fees import GoldFeeSchedule
from pot_research.ml_ranker import (
    LeagueRecipeDataset,
    build_league_recipe_dataset,
    export_lgbm_bundle_artifacts,
    simulate_ml_guided_s1b,
    train_quantile_lgbm,
)
from pot_research.probabilistic_recipes import PROBABILISTIC_POOLS, run_probabilistic_recipe_backtest
from pot_research.recipes import resolve_verified_deterministic_recipes
from pot_research.risk_guard import compute_hourly_tod_mad_anomalies
from pot_research.second_order_lp import run_second_order_local_projection
from pot_research.simulator import LeagueMarketPanel
from pot_research.stage1_engine import run_stage1_variant

CORE_CLEAN_FAMILIES = {"delirium_emotion_3to1", "splinter_combine", "shard_combine"}


def run_stage3_ablation(
    *,
    parquet_dir: Path,
    config_dir: Path,
    out_dir: Path,
    artifact_dir: Path,
) -> dict[str, Any]:
    seasons_cfg = json.loads((config_dir / "seasons.json").read_text(encoding="utf-8"))
    risk_cfg = json.loads((config_dir / "risk_limits.v1.json").read_text(encoding="utf-8"))
    fee_schedule = GoldFeeSchedule.from_file(config_dir / "gold_fee_schedule.v1.json")
    recipes_path = config_dir / "recipes.v1.json"

    seasons = sorted(seasons_cfg["seasons"], key=lambda s: s["order"])
    panels: dict[str, LeagueMarketPanel] = {}
    clean_recipes_map: dict[str, list[Any]] = {}
    mad_masks: dict[str, Any] = {}
    datasets: dict[str, LeagueRecipeDataset] = {}

    day_ahead_rows: list[dict[str, Any]] = []
    prob_recipe_rows: list[dict[str, Any]] = []
    lp_rows: list[dict[str, Any]] = []

    print("=== Stage 3: Loading 5 seasons & extracting causal features ===")
    for s in seasons:
        slug = s["slug"]
        panel = LeagueMarketPanel.from_parquet_dir(parquet_dir / f"league={slug}", risk_cfg)
        all_recs = resolve_verified_deterministic_recipes(recipes_path, panel.assets_records)
        clean_recs = [r for r in all_recs if r.family in CORE_CLEAN_FAMILIES]
        mad_mask, _ = compute_hourly_tod_mad_anomalies(panel.prices, panel.vol_ex, panel.hours)

        # Method #11: Day-Ahead forecasting on recipe + top liquid assets
        unique_aids = sorted({r.input_asset_id for r in clean_recs} | {r.output_asset_id for r in clean_recs} | {"divine", "chaos"})
        da_res, pred_lv = evaluate_day_ahead_models_on_panel(panel, unique_aids)
        for r in da_res:
            day_ahead_rows.append(dataclasses.asdict(r))

        # Method #2: Probabilistic 3:1 recipes (both realistic rarity-weighted and optimistic uniform sensitivity)
        for pool in PROBABILISTIC_POOLS:
            for w_mode in ("rarity_weighted", "uniform"):
                pr = run_probabilistic_recipe_backtest(panel, pool, fee_schedule, risk_cfg, weight_assumption=w_mode)
                prob_recipe_rows.append(dataclasses.asdict(pr))

        # Method #7: Second-order Local Projection on clean recipe bipartite graph
        lp = run_second_order_local_projection(panel, clean_recs, mad_mask, fee_schedule, risk_cfg)
        lp_rows.append(dataclasses.asdict(lp))

        # Method #12: Build strictly causal dataset
        ds = build_league_recipe_dataset(
            panel, clean_recs, fee_schedule, risk_cfg, anomaly_mask=mad_mask, pred_log_vol=pred_lv
        )
        print(f"  -> {panel.league}: {len(clean_recs)} clean recipes, {ds.X.shape[0]:,} hourly candidate rows")

        panels[slug] = panel
        clean_recipes_map[slug] = clean_recs
        mad_masks[slug] = mad_mask
        datasets[slug] = ds

    # --- Expanding Multi-Season Walk-Forward (#27) for Method #12 LightGBM ---
    walk_forward_folds = [
        ("fold1_oos_fate_of_the_vaal", ["dawn-of-the-hunt", "rise-of-the-abyssal"], "fate-of-the-vaal"),
        ("fold2_oos_runes_of_aldur", ["dawn-of-the-hunt", "rise-of-the-abyssal", "fate-of-the-vaal"], "runes-of-aldur"),
        ("fold3_blind_forbidden_rites", ["dawn-of-the-hunt", "rise-of-the-abyssal", "fate-of-the-vaal", "runes-of-aldur"], "forbidden-rites"),
    ]
    scenarios = [
        ("mapping_50k_per_day", 150_000.0, 50_000.0 / 24.0),
        ("zero_income_2m", 2_000_000.0, 0.0),
    ]

    wf_metrics: list[dict[str, Any]] = []
    wf_ablation_runs: list[dict[str, Any]] = []
    final_bundle = None
    final_test_ds = None

    for fold_name, train_slugs, test_slug in walk_forward_folds:
        tr_ds = [datasets[sl] for sl in train_slugs]
        te_ds = datasets[test_slug]
        bundle = train_quantile_lgbm(tr_ds, te_ds, num_boost_round=180, seed=42)
        print(f"[WF {fold_name}] OOS metrics: {bundle.oos_metrics}")

        imp = bundle.model_q50.feature_importance(importance_type="gain")
        top_feats = sorted(
            [(n, round(float(v), 1)) for n, v in zip(bundle.feature_names, imp)],
            key=lambda x: -x[1],
        )[:8]
        wf_metrics.append(
            {
                "fold": fold_name,
                "train_leagues": bundle.train_leagues,
                "test_league": bundle.test_league,
                **bundle.oos_metrics,
                "top_features_gain": top_feats,
            }
        )

        panel_te = panels[test_slug]
        recs_te = clean_recipes_map[test_slug]
        mask_te = mad_masks[test_slug]

        for scen_name, init_gold, hourly_gold in scenarios:
            # Strong non-ML baseline: S1b_clean_plus_mad22
            base_res = run_stage1_variant(
                panel_te,
                recs_te,
                fee_schedule,
                risk_cfg,
                variant="S1b_plus_gold_scheduler_17_18_19",
                gold_scenario=scen_name,
                initial_capital_ex=1000.0,
                initial_gold=init_gold,
                hourly_gold_income=hourly_gold,
                anomaly_mask=mask_te,
            )
            base_dict = dataclasses.asdict(base_res)
            base_dict["variant"] = "S1b_clean_plus_mad22_ref"
            base_dict["fold"] = fold_name
            wf_ablation_runs.append(base_dict)

            # ML-guided LightGBM q50 + q10 risk-adjusted scheduler
            ml_res = simulate_ml_guided_s1b(
                panel_te,
                recs_te,
                te_ds,
                bundle,
                fee_schedule,
                risk_cfg,
                variant="S3_lgbm_q50_q10_guided",
                gold_scenario=scen_name,
                initial_capital_ex=1000.0,
                initial_gold=init_gold,
                hourly_gold_income=hourly_gold,
                q10_tail_weight=0.25,
                min_pred_q50=0.015,
                min_pred_q10=-0.15,
                anomaly_mask=mask_te,
            )
            ml_dict = dataclasses.asdict(ml_res)
            ml_dict["fold"] = fold_name
            wf_ablation_runs.append(ml_dict)

            # Conservative high-precision ML variant (stricter q10 tail gate >= -0.06)
            ml_strict = simulate_ml_guided_s1b(
                panel_te,
                recs_te,
                te_ds,
                bundle,
                fee_schedule,
                risk_cfg,
                variant="S3_lgbm_strict_tail_gate",
                gold_scenario=scen_name,
                initial_capital_ex=1000.0,
                initial_gold=init_gold,
                hourly_gold_income=hourly_gold,
                q10_tail_weight=0.40,
                min_pred_q50=0.03,
                min_pred_q10=-0.06,
                anomaly_mask=mask_te,
            )
            mls_dict = dataclasses.asdict(ml_strict)
            mls_dict["fold"] = fold_name
            wf_ablation_runs.append(mls_dict)

        if test_slug == "forbidden-rites":
            final_bundle = bundle
            final_test_ds = te_ds

    # Export production JSON model artifact from Fold 3 (trained on 4 prior leagues, blind-tested on Forbidden Rites)
    manifest_exported = None
    if final_bundle is not None and final_test_ds is not None:
        manifest_exported = str(export_lgbm_bundle_artifacts(final_bundle, final_test_ds, artifact_dir, golden_count=50))
        print(f"[EXPORT] Exported JSON tree models + 50 golden fixtures -> {manifest_exported}")

    report = {
        "schema_version": "1.0.0",
        "stage": "stage-3-ml-ranker-day-ahead-prob-recipes-lp",
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "exported_model_manifest": manifest_exported,
        "day_ahead_results": day_ahead_rows,
        "probabilistic_recipe_results": prob_recipe_rows,
        "second_order_lp_results": lp_rows,
        "walk_forward_ml_metrics": wf_metrics,
        "walk_forward_ablation_runs": wf_ablation_runs,
    }

    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "stage3_ablation_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    md = render_markdown(report)
    (out_dir / "stage3_ablation_report.md").write_text(md, encoding="utf-8")
    print(f"Wrote Stage 3 Markdown -> {out_dir / 'stage3_ablation_report.md'}")
    return report


def _pct(x: float) -> str:
    return f"{x * 100:+.1f}%"


def render_markdown(report: dict[str, Any]) -> str:
    lines = [
        "# Stage 3 Ablation Study Report (Methods #11 Day-Ahead + #12 LightGBM Quantile + #2 Prob Recipes + #7 Second-Order LP)",
        "",
        f"- Generated UTC: `{report['generated_at_utc']}`",
        f"- Exported Model Artifact: `{report['exported_model_manifest']}`",
        "- Walk-Forward Discipline (#27): Expanding season folds, zero lookahead, strict `B_{t-1} -> B_{t+1}` execution.",
        "",
        "## 1. Method #12: Multi-Season Walk-Forward LightGBM Quantile Regression (`q50` / `q10`) — OOS Statistical Quality",
        "",
        "| Fold | Test Season (OOS) | Train Rows | Test Rows | OOS MAE (q50) | OOS Corr (q50) | q10 Empirical Tail Rate | Top-20% Realized ROI | Bottom-20% Realized ROI | Top Features (Gain) |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
    ]
    for m in report["walk_forward_ml_metrics"]:
        tf = ", ".join(f"{n}" for n, _ in m["top_features_gain"][:4])
        lines.append(
            f"| `{m['fold']}` | {m['test_league']} | {m['n_train']:,} | {m['n_test']:,} | {m['oos_mae_q50']:.4f} | "
            f"{m['oos_corr_q50']:+.3f} | {m['oos_q10_empirical_tail_rate']*100:.1f}% | "
            f"{_pct(m['oos_top20pct_mean_roi'])} | {_pct(m['oos_bot20pct_mean_roi'])} | `{tf}` |"
        )

    lines += [
        "",
        "## 2. Method #12 End-to-End OOS Trading Ablation (`S1b_clean_plus_mad22` vs `S3_lgbm`)",
        "",
        "| Gold Scenario | OOS Season | Variant | Trades | Real Basket ROI | Real Gain / 100k Gold | Win Rate | Mean Trade ROI | MaxDD (Real) |",
        "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for r in report["walk_forward_ablation_runs"]:
        lines.append(
            f"| `{r['gold_scenario']}` | {r['league']} | `{r['variant']}` | {r['trades_executed']} | "
            f"{_pct(r['real_basket_roi'])} | {r['real_basket_gain_per_100k_gold']:+.2f} | "
            f"{_pct(r['win_rate'])} | {_pct(r['mean_trade_roi'])} | {_pct(r['max_drawdown_real'])} |"
        )

    lines += [
        "",
        "## 3. Method #11: Day-Ahead Electricity-Style Hourly Forecast (Ridge vs Lasso vs Naive Persistence, 5-Season Mean)",
        "",
        "| Target | Model | Mean OOS R2 | Mean OOS MAE | Mean OOS Corr |",
        "| --- | --- | ---: | ---: | ---: |",
    ]
    for target in ("log_vol", "volatility"):
        for m_name in ("naive_persistence", "ridge", "lasso"):
            grp = [x for x in report["day_ahead_results"] if x["target"] == target and x["model_name"] == m_name]
            if not grp:
                continue
            n = len(grp)
            lines.append(
                f"| `{target}` | `{m_name}` | {sum(x['oos_r2'] for x in grp)/n:+.4f} | "
                f"{sum(x['oos_mae'] for x in grp)/n:.4f} | {sum(x['oos_corr'] for x in grp)/n:+.4f} |"
            )

    lines += [
        "",
        "## 4. Method #2: Probabilistic 3:1 Recipes (Monte Carlo Tail-Gated, `mapping_50k_per_day`, Weight Sensitivity)",
        "",
        "| Pool | Weight Assumption | 5-Season Trades | Batches Crafted | MC-Gated Skips | Mean Real ROI | Mean Win Rate | Mean MaxDD |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for pool_id in sorted({x["pool_id"] for x in report["probabilistic_recipe_results"]}):
        for w_mode in ("rarity_weighted", "uniform"):
            grp = [
                x
                for x in report["probabilistic_recipe_results"]
                if x["pool_id"] == pool_id and x.get("weight_assumption") == w_mode
            ]
            if not grp:
                continue
            n = len(grp)
            lines.append(
                f"| `{pool_id}` | `{w_mode}` | {sum(x['trades_executed'] for x in grp)} | {sum(x['batches_crafted'] for x in grp)} | "
                f"{sum(x['mc_gated_skips'] for x in grp)} | {_pct(sum(x['real_basket_roi'] for x in grp)/n)} | "
                f"{_pct(sum(x['win_rate'] for x in grp)/n)} | {_pct(sum(x['max_drawdown_real'] for x in grp)/n)} |"
            )

    lines += [
        "",
        "## 5. Method #7: Post-Shock Second-Order Transmission (Recipe Bipartite Graph Local Projection, Pooled 5 Seasons)",
        "",
        "| Horizon (h) | Total Shock Events | Mean Beta (Excess Ret) | Mean t-stat | Median Net Trade ROI After Slip |",
        "| ---: | ---: | ---: | ---: | ---: |",
    ]
    for h in (1, 2, 3, 6, 12):
        h_rows = [hr for lp in report["second_order_lp_results"] for hr in lp["horizons"] if hr["horizon_hours"] == h and hr["n_events"] > 0]
        if not h_rows:
            continue
        n = len(h_rows)
        lines.append(
            f"| +{h}h | {sum(x['n_events'] for x in h_rows)} | {sum(x['beta_excess_ret'] for x in h_rows)/n:+.4f} | "
            f"{sum(x['t_stat'] for x in h_rows)/n:+.2f} | {_pct(sum(x['mean_net_trade_roi_after_slip'] for x in h_rows)/n)} |"
        )

    lines.append("")
    return "\n".join(lines)


def main() -> None:
    run_stage3_ablation(
        parquet_dir=Path("research/data/parquet"),
        config_dir=Path("config/domain"),
        out_dir=Path("docs/research"),
        artifact_dir=Path("artifacts/models/stage3_lgbm_v1"),
    )


if __name__ == "__main__":
    main()
