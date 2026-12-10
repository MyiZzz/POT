#!/usr/bin/env python3
"""Stage 4 GPU Deep Learning Ablation Study (#13 Shallow GNN, #14 Shared LSTM, #15 PatchTST) vs Stage 3 LightGBM.

Designed to run on Google Colab GPU (T4 / L4 / A100) using the 5-season Parquet dataset in Google Drive:
  - Strict Expanding Multi-Season Walk-Forward (#27):
      Fold 1: Train [Dawn, Abyssal] -> Test [Fate of the Vaal]
      Fold 2: Train [Dawn, Abyssal, Fate] -> Test [Runes of Aldur]
      Fold 3: Train [Dawn, Abyssal, Fate, Runes] -> STRICT BLIND TEST [Forbidden Rites 0.5.5]
  - Evaluates all models under identical B_{t-1} -> B_{t+1} 3-branch execution, #16-#19 gold scheduler, #22 MAD guard.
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
    train_quantile_lgbm,
)
from pot_research.recipes import resolve_verified_deterministic_recipes
from pot_research.risk_guard import compute_hourly_tod_mad_anomalies
from pot_research.simulator import LeagueMarketPanel
from pot_research.stage4_deep_models import (
    Stage4DeepDataset,
    build_stage4_deep_dataset,
    simulate_predicted_quantiles_on_s1b,
    train_and_predict_stage4_torch,
)

CORE_CLEAN_FAMILIES = {"delirium_emotion_3to1", "splinter_combine", "shard_combine"}


def run_stage4_deep_ablation(
    *,
    parquet_dir: Path,
    config_dir: Path,
    out_dir: Path,
    epochs: int = 12,
    batch_size: int = 256,
) -> dict[str, Any]:
    seasons_cfg = json.loads((config_dir / "seasons.json").read_text(encoding="utf-8"))
    risk_cfg = json.loads((config_dir / "risk_limits.v1.json").read_text(encoding="utf-8"))
    fee_schedule = GoldFeeSchedule.from_file(config_dir / "gold_fee_schedule.v1.json")
    recipes_path = config_dir / "recipes.v1.json"

    seasons = sorted(seasons_cfg["seasons"], key=lambda s: s["order"])
    panels: dict[str, LeagueMarketPanel] = {}
    clean_recipes_map: dict[str, list[Any]] = {}
    mad_masks: dict[str, Any] = {}
    base_datasets: dict[str, LeagueRecipeDataset] = {}
    deep_datasets: dict[str, Stage4DeepDataset] = {}

    print("=== Stage 4: Building causal tabular + 168h sequence + typed recipe-graph datasets ===")
    for s in seasons:
        slug = s["slug"]
        panel = LeagueMarketPanel.from_parquet_dir(parquet_dir / f"league={slug}", risk_cfg)
        all_recs = resolve_verified_deterministic_recipes(recipes_path, panel.assets_records)
        clean_recs = [r for r in all_recs if r.family in CORE_CLEAN_FAMILIES]
        mad_mask, _ = compute_hourly_tod_mad_anomalies(panel.prices, panel.vol_ex, panel.hours)
        unique_aids = sorted({r.input_asset_id for r in clean_recs} | {r.output_asset_id for r in clean_recs} | {"divine", "chaos"})
        _, pred_lv = evaluate_day_ahead_models_on_panel(panel, unique_aids)
        b_ds = build_league_recipe_dataset(panel, clean_recs, fee_schedule, risk_cfg, anomaly_mask=mad_mask, pred_log_vol=pred_lv)
        d_ds = build_stage4_deep_dataset(panel, clean_recs, b_ds, seq_len=168)
        print(f"  -> {panel.league}: {d_ds.X_seq.shape[0]:,} rows, seq={d_ds.X_seq.shape[1:]}")

        panels[slug] = panel
        clean_recipes_map[slug] = clean_recs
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

    for fold_name, tr_slugs, te_slug in folds:
        panel_te = panels[te_slug]
        recs_te = clean_recipes_map[te_slug]
        mask_te = mad_masks[te_slug]
        b_te = base_datasets[te_slug]
        d_te = deep_datasets[te_slug]

        # Reference Champion: Stage 3 LightGBM (strict tail gate)
        lgbm_bundle = train_quantile_lgbm([base_datasets[s] for s in tr_slugs], b_te, num_boost_round=180, seed=42)
        p50_lgb, p10_lgb = lgbm_bundle.predict(b_te.X)
        model_metrics.append({"fold": fold_name, "test_league": panel_te.league, "model": "S3_lgbm_12_ref", **lgbm_bundle.oos_metrics})
        lgb_sim = simulate_predicted_quantiles_on_s1b(
            panel_te,
            recs_te,
            b_te,
            p50_lgb,
            p10_lgb,
            fee_schedule,
            risk_cfg,
            variant="S3_lgbm_12_ref",
            gold_scenario="mapping_50k_per_day",
            anomaly_mask=mask_te,
        )
        ablation_runs.append({"fold": fold_name, **dataclasses.asdict(lgb_sim)})

        # Stage 4 Deep Models: #13 GNN, #14 Shared LSTM, #15 PatchTST
        for kind, label in (
            ("gnn_13", "S4_gnn_13"),
            ("lstm_14", "S4_lstm_14"),
            ("patchtst_15", "S4_patchtst_15"),
        ):
            print(f"[Stage 4 {fold_name}] Training {label} (epochs={epochs})...")
            p50, p10, m = train_and_predict_stage4_torch(
                kind,
                [deep_datasets[s] for s in tr_slugs],
                d_te,
                epochs=epochs,
                batch_size=batch_size,
                seed=42,
            )
            print(f"  -> {label} OOS: {m}")
            model_metrics.append({"fold": fold_name, "test_league": panel_te.league, "model": label, **m})
            sim = simulate_predicted_quantiles_on_s1b(
                panel_te,
                recs_te,
                b_te,
                p50,
                p10,
                fee_schedule,
                risk_cfg,
                variant=label,
                gold_scenario="mapping_50k_per_day",
                anomaly_mask=mask_te,
            )
            ablation_runs.append({"fold": fold_name, **dataclasses.asdict(sim)})

    report = {
        "schema_version": "1.0.0",
        "stage": "stage-4-gpu-deep-models-gnn-lstm-patchtst",
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "model_metrics": model_metrics,
        "ablation_runs": ablation_runs,
    }
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "stage4_deep_ablation_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    md = render_markdown(report)
    (out_dir / "stage4_deep_ablation_report.md").write_text(md, encoding="utf-8")
    print(f"Wrote Stage 4 report -> {out_dir / 'stage4_deep_ablation_report.md'}")
    return report


def render_markdown(report: dict[str, Any]) -> str:
    lines = [
        "# Stage 4 GPU Deep Learning Ablation (#13 GNN / #14 Shared LSTM / #15 PatchTST vs #12 LightGBM)",
        "",
        f"- Generated UTC: `{report['generated_at_utc']}`",
        "- Identical Walk-Forward Folds (#27) & `B_{t-1} -> B_{t+1}` strict execution (`mapping_50k_per_day`, strict q10 tail gate).",
        "",
        "## 1. OOS Statistical Comparison",
        "",
        "| Fold | Test Season | Model | OOS MAE (q50) | OOS Corr (q50) | q10 Tail Rate | Top-20% ROI | Bot-20% ROI |",
        "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |",
    ]
    for m in report["model_metrics"]:
        lines.append(
            f"| `{m['fold']}` | {m['test_league']} | `{m['model']}` | {m['oos_mae_q50']:.4f} | "
            f"{m['oos_corr_q50']:+.3f} | {m['oos_q10_empirical_tail_rate']*100:.1f}% | "
            f"{m['oos_top20pct_mean_roi']*100:+.1f}% | {m['oos_bot20pct_mean_roi']*100:+.1f}% |"
        )

    lines += [
        "",
        "## 2. End-to-End OOS Trading Comparison (`mapping_50k_per_day`)",
        "",
        "| Fold | Test Season | Model | Trades | Real Basket ROI | Real Gain / 100k Gold | Win Rate | MaxDD (Real) |",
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
    run_stage4_deep_ablation(
        parquet_dir=Path("research/data/parquet"),
        config_dir=Path("config/domain"),
        out_dir=Path("docs/research"),
    )


if __name__ == "__main__":
    main()
