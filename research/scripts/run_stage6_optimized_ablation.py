#!/usr/bin/env python3
"""Stage 6 Comprehensive Optimization Runner (Google Colab Tesla T4 GPU):
  1. 35-feature causal dataset (+5 persistence/stability/macro/gold-payback features)
  2. 3-seed bagged LightGBM v2 + inner-val early stopping + conformal q10
  3. 3-seed GPU Residual LSTM v2 (24 epochs, CosineLR, inner-val checkpoint, non-crossing head)
  4. 3-seed GPU RevIN PatchTST v2 (24 epochs, CosineLR, inner-val checkpoint, non-crossing head)
  5. Tri-Model Conformal Ensemble (0.40 LGBM_v2 + 0.35 LSTM_v2 + 0.25 PatchTST_v2)
  6. Unified Champion Evaluation: Method #20 CVaR-95% MILP (gamma=0.5) + Method #24 Stress Cap & EOS Taper
     compared head-to-head against Stage 3/4/5 baselines across Folds 1-3!
"""

from __future__ import annotations

import dataclasses
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np

from pot_research.day_ahead import evaluate_day_ahead_models_on_panel
from pot_research.gold_fees import GoldFeeSchedule
from pot_research.ml_ranker import LeagueRecipeDataset
from pot_research.recipes import resolve_verified_deterministic_recipes
from pot_research.risk_guard import compute_hourly_tod_mad_anomalies
from pot_research.simulator import LeagueMarketPanel
from pot_research.stage4_deep_models import Stage4DeepDataset, build_stage4_deep_dataset, simulate_predicted_quantiles_on_s1b
from pot_research.stage6_optimized import (
    _compute_oos_metrics,
    build_stage6_recipe_dataset,
    conformal_q10_shift,
    export_stage6_lgbm_v2_artifacts,
    simulate_unified_cvar_stress_champion,
    train_stage6_deep_v2_torch,
    train_stage6_lgbm_v2,
)

CORE_CLEAN_FAMILIES = {"delirium_emotion_3to1", "splinter_combine", "shard_combine"}


def run_stage6_optimized_ablation(
    *,
    parquet_dir: Path,
    config_dir: Path,
    out_dir: Path,
    artifact_dir: Path,
    epochs: int = 24,
    batch_size: int = 256,
) -> dict[str, Any]:
    seasons_cfg = json.loads((config_dir / "seasons.json").read_text(encoding="utf-8"))
    risk_cfg = json.loads((config_dir / "risk_limits.v1.json").read_text(encoding="utf-8"))
    fee_schedule = GoldFeeSchedule.from_file(config_dir / "gold_fee_schedule.v1.json")
    recipes_path = config_dir / "recipes.v1.json"

    seasons = sorted(seasons_cfg["seasons"], key=lambda s: s["order"])
    panels: dict[str, LeagueMarketPanel] = {}
    clean_recs_map: dict[str, list[Any]] = {}
    mad_masks: dict[str, Any] = {}
    base_datasets: dict[str, LeagueRecipeDataset] = {}
    deep_datasets: dict[str, Stage4DeepDataset] = {}

    print("=== Stage 6 Optimized: Building 35-feature + 168h sequence + graph datasets ===")
    for s in seasons:
        slug = s["slug"]
        panel = LeagueMarketPanel.from_parquet_dir(parquet_dir / f"league={slug}", risk_cfg)
        all_recs = resolve_verified_deterministic_recipes(recipes_path, panel.assets_records)
        clean_recs = [r for r in all_recs if r.family in CORE_CLEAN_FAMILIES]
        mad_mask, _ = compute_hourly_tod_mad_anomalies(panel.prices, panel.vol_ex, panel.hours)
        unique_aids = sorted({r.input_asset_id for r in clean_recs} | {r.output_asset_id for r in clean_recs} | {"divine", "chaos"})
        _, pred_lv = evaluate_day_ahead_models_on_panel(panel, unique_aids)
        b_ds = build_stage6_recipe_dataset(panel, clean_recs, fee_schedule, risk_cfg, anomaly_mask=mad_mask, pred_log_vol=pred_lv)
        d_ds = build_stage4_deep_dataset(panel, clean_recs, b_ds, seq_len=168)
        print(f"  -> {panel.league}: {b_ds.X.shape[0]:,} rows, F={b_ds.X.shape[1]}, seq={d_ds.X_seq.shape[1:]}")

        panels[slug] = panel
        clean_recs_map[slug] = clean_recs
        mad_masks[slug] = mad_mask
        base_datasets[slug] = b_ds
        deep_datasets[slug] = d_ds

    folds = [
        ("fold1_oos_fate_of_the_vaal", ["dawn-of-the-hunt", "rise-of-the-abyssal"], "fate-of-the-vaal"),
        ("fold2_oos_runes_of_aldur", ["dawn-of-the-hunt", "rise-of-the-abyssal", "fate-of-the-vaal"], "runes-of-aldur"),
        ("fold3_blind_forbidden_rites", ["dawn-of-the-hunt", "rise-of-the-abyssal", "fate-of-the-vaal", "runes-of-aldur"], "forbidden-rites"),
    ]

    model_metrics: list[dict[str, Any]] = []
    ablation_runs: list[dict[str, Any]] = []
    final_lgbm_bundle = None
    final_te_ds = None

    for fold_name, tr_slugs, te_slug in folds:
        panel_te = panels[te_slug]
        recs_te = clean_recs_map[te_slug]
        mask_te = mad_masks[te_slug]
        b_te = base_datasets[te_slug]
        d_te = deep_datasets[te_slug]
        b_tr = [base_datasets[s] for s in tr_slugs]
        d_tr = [deep_datasets[s] for s in tr_slugs]

        # 1. LightGBM v2 (35 features, 3-seed bagged, inner-val early stopping + conformal q10)
        print(f"[Stage 6 {fold_name}] Training S6_lgbm_v2 (3 seeds, 35 features)...")
        lgb_bundle, lgb_p50, lgb_p10, lgb_v50, lgb_v10 = train_stage6_lgbm_v2(b_tr, b_te)
        print(f"  -> S6_lgbm_v2 OOS: {lgb_bundle.oos_metrics}")
        model_metrics.append({"fold": fold_name, "test_league": panel_te.league, "model": "S6_lgbm_v2", **lgb_bundle.oos_metrics})

        # 2. Residual LSTM v2 (3 seeds, 24 epochs, CosineLR, inner-val checkpoint, non-crossing head)
        print(f"[Stage 6 {fold_name}] Training S6_lstm_v2 (3 seeds x {epochs} epochs)...")
        lstm_p50, lstm_p10, lstm_v50, lstm_v10, lstm_m = train_stage6_deep_v2_torch("lstm_v2", d_tr, d_te, epochs=epochs, batch_size=batch_size)
        print(f"  -> S6_lstm_v2 OOS: {lstm_m}")
        model_metrics.append({"fold": fold_name, "test_league": panel_te.league, "model": "S6_lstm_v2", **lstm_m})

        # 3. RevIN PatchTST v2 (3 seeds, 24 epochs, CosineLR, inner-val checkpoint, non-crossing head)
        print(f"[Stage 6 {fold_name}] Training S6_patchtst_v2 (3 seeds x {epochs} epochs)...")
        pt_p50, pt_p10, pt_v50, pt_v10, pt_m = train_stage6_deep_v2_torch("patchtst_v2", d_tr, d_te, epochs=epochs, batch_size=batch_size)
        print(f"  -> S6_patchtst_v2 OOS: {pt_m}")
        model_metrics.append({"fold": fold_name, "test_league": panel_te.league, "model": "S6_patchtst_v2", **pt_m})

        # 4. Tri-Model Conformal Ensemble (0.40 LGBM_v2 + 0.35 LSTM_v2 + 0.25 PatchTST_v2)
        ens_p50 = 0.40 * lgb_p50 + 0.35 * lstm_p50 + 0.25 * pt_p50
        ens_p10_raw = 0.40 * lgb_p10 + 0.35 * lstm_p10 + 0.25 * pt_p10
        ens_v10_raw = 0.40 * lgb_v10 + 0.35 * lstm_v10 + 0.25 * pt_v10
        # Chronological inner-val y for ensemble conformal polish
        y_va_parts = []
        for ds in b_tr:
            cut = max(1, int(len(ds.y_roi) * 0.85))
            y_va_parts.append(ds.y_roi[cut:])
        y_va_all = np.concatenate(y_va_parts)
        ens_shift = conformal_q10_shift(y_va_all, ens_v10_raw, target_alpha=0.10)
        ens_p10 = np.minimum(ens_p10_raw + ens_shift, ens_p50)
        ens_m = _compute_oos_metrics(b_te.y_roi, ens_p50, ens_p10, sum(len(x.y_roi) for x in b_tr), ens_shift, device="ensemble")
        print(f"  -> S6_tri_ensemble OOS: {ens_m}")
        model_metrics.append({"fold": fold_name, "test_league": panel_te.league, "model": "S6_tri_ensemble", **ens_m})

        # Evaluate each model under BOTH greedy (#18+#19) AND unified #20 CVaR MILP + #24 Stress/EOS!
        for lbl, p50, p10 in (
            ("S6_lgbm_v2", lgb_p50, lgb_p10),
            ("S6_lstm_v2", lstm_p50, lstm_p10),
            ("S6_patchtst_v2", pt_p50, pt_p10),
            ("S6_tri_ensemble", ens_p50, ens_p10),
        ):
            sim_greedy = simulate_predicted_quantiles_on_s1b(
                panel_te, recs_te, b_te, p50, p10, fee_schedule, risk_cfg,
                variant=f"{lbl}_greedy", gold_scenario="mapping_50k_per_day", anomaly_mask=mask_te,
            )
            ablation_runs.append({"fold": fold_name, **dataclasses.asdict(sim_greedy)})

            sim_cvar = simulate_unified_cvar_stress_champion(
                panel_te, recs_te, b_te, p50, p10, fee_schedule, risk_cfg,
                variant=f"{lbl}_plus_cvar20_stress24", gamma_cvar=0.5, enable_rule24_stress_eos=True, anomaly_mask=mask_te,
            )
            ablation_runs.append({"fold": fold_name, **dataclasses.asdict(sim_cvar)})

        if te_slug == "forbidden-rites":
            final_lgbm_bundle = lgb_bundle
            final_te_ds = b_te

    exported_manifest = None
    if final_lgbm_bundle is not None and final_te_ds is not None:
        exported_manifest = str(export_stage6_lgbm_v2_artifacts(final_lgbm_bundle, final_te_ds, artifact_dir))
        print(f"[EXPORT] Stage 6 bagged LightGBM v2 -> {exported_manifest}")

    report = {
        "schema_version": "2.0.0",
        "stage": "stage-6-optimized-ensemble-cvar-stress",
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "exported_model_manifest": exported_manifest,
        "model_metrics": model_metrics,
        "ablation_runs": ablation_runs,
    }
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "stage6_optimized_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    (out_dir / "stage6_optimized_report.md").write_text(render_stage6_md(report), encoding="utf-8")
    print(f"Wrote Stage 6 Optimized report -> {out_dir / 'stage6_optimized_report.md'}")
    return report


def render_stage6_md(report: dict[str, Any]) -> str:
    lines = [
        "# Stage 6 Comprehensive Optimization Report (35-Feature v2 + 3-Seed Bagging + RevIN PatchTST + Residual LSTM + Conformal q10 + #20 CVaR MILP + #24 Stress/EOS)",
        "",
        f"- Generated UTC: `{report['generated_at_utc']}`",
        f"- Exported Artifact: `{report['exported_model_manifest']}`",
        "- Strict Walk-Forward (#27): chronological inner-val early stopping & conformal shift ONLY on train seasons; zero test leakage.",
        "",
        "## 1. OOS Statistical Quality Comparison (Before vs After Optimization)",
        "",
        "| Fold | Test Season | Model | OOS MAE (q50) | OOS Corr (q50) | q10 Tail Rate | Conformal Shift | Top-20% ROI | Bot-20% ROI |",
        "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for m in report["model_metrics"]:
        lines.append(
            f"| `{m['fold']}` | {m['test_league']} | `{m['model']}` | {m['oos_mae_q50']:.4f} | "
            f"{m['oos_corr_q50']:+.3f} | {m['oos_q10_empirical_tail_rate']*100:.1f}% | "
            f"{m['conformal_shift_q10']:+.4f} | {m['oos_top20pct_mean_roi']*100:+.1f}% | {m['oos_bot20pct_mean_roi']*100:+.1f}% |"
        )

    lines += [
        "",
        "## 2. End-to-End OOS Trading Comparison (`mapping_50k_per_day`, Greedy vs Unified `#20 CVaR + #24 Stress/EOS`)",
        "",
        "| Fold | Test Season | Variant | Trades | Real Basket ROI | Real Gain / 100k Gold | Win Rate | MaxDD (Real) |",
        "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |",
    ]
    for r in report["ablation_runs"]:
        lines.append(
            f"| `{r['fold']}` | {r['league']} | `{r['variant']}` | {r['trades_executed']} | "
            f"{r['real_basket_roi']*100:+.1f}% | {r['real_basket_gain_per_100k_gold']:+.2f} | "
            f"{r['win_rate']*100:.1f}% | {r['max_drawdown_real']*100:.1f}% |"
        )
    lines.append("")
    return "\n".join(lines)


def main() -> None:
    run_stage6_optimized_ablation(
        parquet_dir=Path("research/data/parquet"),
        config_dir=Path("config/domain"),
        out_dir=Path("docs/research"),
        artifact_dir=Path("artifacts/models/stage6_lgbm_v2"),
    )


if __name__ == "__main__":
    main()
