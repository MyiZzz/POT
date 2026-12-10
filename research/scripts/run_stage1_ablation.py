#!/usr/bin/env python3
"""Stage 1 Ablation Study across all 5 historical PoE2 seasons.

Ablation ladder (strictly same 1H lag B_{t-1} -> B_{t+1} referee, same #16 gold schedule, same verified recipes):
  1. S0_baseline_verified_ex          : Exalted cash reserve + Ex settlement + legacy ROI ranking
  2. S1a_basket_reserve_only          : Basket reserve + optimal settlement (Div/Chaos/Ex) + legacy ROI ranking
  3. S1b_plus_gold_scheduler_17_18_19 : S1a + Methods #17/#18/#19 (node checks + hysteresis lambda_t + greedy batch)
  4. S1c_plus_inventory_paths_1_3     : S1b + Method #1 (3 inventory subpaths) + Method #3 (negative spread substitution)

Tested under 3 gold supply scenarios:
  - zero_income_150k     : 150,000 initial gold, 0/h passive income (pure gold-efficiency stress test)
  - zero_income_2m       : 2,000,000 initial gold, 0/h passive income (matches Stage 0 abundant baseline)
  - mapping_50k_per_day  : 150,000 initial gold + ~2,083 gold/h active player mapping supply
"""

from __future__ import annotations

import argparse
import dataclasses
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from pot_research.gold_fees import GoldFeeSchedule
from pot_research.recipes import resolve_verified_deterministic_recipes
from pot_research.simulator import LeagueMarketPanel
from pot_research.stage1_engine import run_stage1_variant

VARIANTS = [
    "S0_baseline_verified_ex",
    "S1a_basket_reserve_only",
    "S1b_plus_gold_scheduler_17_18_19",
    "S1c_plus_inventory_paths_1_3",
]

SCENARIOS = [
    ("zero_income_150k", 150_000.0, 0.0),
    ("zero_income_2m", 2_000_000.0, 0.0),
    ("mapping_50k_per_day", 150_000.0, 50_000.0 / 24.0),
]


def run_stage1_ablation(
    *,
    parquet_dir: Path,
    config_dir: Path,
    out_dir: Path,
    only_slugs: list[str] | None = None,
) -> dict[str, Any]:
    seasons_cfg = json.loads((config_dir / "seasons.json").read_text(encoding="utf-8"))
    risk_cfg = json.loads((config_dir / "risk_limits.v1.json").read_text(encoding="utf-8"))
    fee_schedule = GoldFeeSchedule.from_file(config_dir / "gold_fee_schedule.v1.json")
    recipes_cfg_path = config_dir / "recipes.v1.json"

    seasons = seasons_cfg["seasons"]
    if only_slugs:
        wanted = set(only_slugs)
        seasons = [s for s in seasons if s["slug"] in wanted]

    runs: list[dict[str, Any]] = []
    for season in seasons:
        slug = season["slug"]
        league_dir = parquet_dir / f"league={slug}"
        if not (league_dir / "market_hourly.parquet").exists():
            continue
        panel = LeagueMarketPanel.from_parquet_dir(league_dir, risk_cfg)
        recipes = resolve_verified_deterministic_recipes(recipes_cfg_path, panel.assets_records)

        for scen_name, init_gold, hourly_gold in SCENARIOS:
            for variant in VARIANTS:
                summary = run_stage1_variant(
                    panel,
                    recipes,
                    fee_schedule,
                    risk_cfg,
                    variant=variant,
                    gold_scenario=scen_name,
                    initial_capital_ex=1000.0,
                    initial_gold=init_gold,
                    hourly_gold_income=hourly_gold,
                    gold_multiplier=1.0,
                    delay_hours=1,
                )
                runs.append(dataclasses.asdict(summary))

    # Compute cross-season aggregate means per (scenario, variant)
    aggregates: list[dict[str, Any]] = []
    for scen_name, _, _ in SCENARIOS:
        for variant in VARIANTS:
            group = [r for r in runs if r["gold_scenario"] == scen_name and r["variant"] == variant]
            if not group:
                continue
            n = len(group)
            aggregates.append(
                {
                    "gold_scenario": scen_name,
                    "variant": variant,
                    "leagues": n,
                    "mean_real_basket_roi": round(sum(r["real_basket_roi"] for r in group) / n, 4),
                    "median_real_basket_roi": round(sorted(r["real_basket_roi"] for r in group)[n // 2], 4),
                    "mean_real_gain_per_100k_gold": round(sum(r["real_basket_gain_per_100k_gold"] for r in group) / n, 3),
                    "mean_win_rate": round(sum(r["win_rate"] for r in group) / n, 4),
                    "mean_max_dd_real": round(sum(r["max_drawdown_real"] for r in group) / n, 4),
                    "total_trades_5_seasons": sum(r["trades_executed"] for r in group),
                    "total_gold_spent_5_seasons": sum(r["total_gold_spent"] for r in group),
                }
            )

    report = {
        "schema_version": "1.0.0",
        "stage": "stage-1-gold-scheduler-and-inventory-ablation",
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "gold_fee_schedule_version": fee_schedule.version,
        "cross_season_aggregates": aggregates,
        "runs": runs,
    }

    out_dir.mkdir(parents=True, exist_ok=True)
    json_path = out_dir / "stage1_ablation_report.json"
    md_path = out_dir / "stage1_ablation_report.md"
    json_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    md_path.write_text(render_markdown(report), encoding="utf-8")
    print(f"Wrote Stage 1 JSON -> {json_path}")
    print(f"Wrote Stage 1 Markdown -> {md_path}")
    return report


def _pct(x: float) -> str:
    return f"{x * 100:+.1f}%"


def render_markdown(report: dict[str, Any]) -> str:
    lines: list[str] = [
        "# Stage 1 Ablation Study Report (Basket Reserve + Methods #17/#18/#19 + Methods #1/#3)",
        "",
        f"- Generated UTC: `{report['generated_at_utc']}`",
        f"- Gold Fee Schedule: `{report['gold_fee_schedule_version']}` (receive-side per-unit, no refund on cancel)",
        "- Clock: Strict `B_{t-1}` observation -> `B_{t+1}` execution with directional slippage & 3-branch fills across all 5 seasons.",
        "",
        "## 1. Cross-Season Ablation Summary (5-Season Mean / Median)",
        "",
        "| Gold Scenario | Variant | Mean Real Basket ROI | Median Real Basket ROI | Real Gain / 100k Gold | Mean Win Rate | Mean MaxDD (Real) | 5-Season Trades | 5-Season Gold Spent |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for a in report["cross_season_aggregates"]:
        lines.append(
            f"| `{a['gold_scenario']}` | `{a['variant']}` | {_pct(a['mean_real_basket_roi'])} | "
            f"{_pct(a['median_real_basket_roi'])} | {a['mean_real_gain_per_100k_gold']:+.2f} | "
            f"{_pct(a['mean_win_rate'])} | {_pct(a['mean_max_dd_real'])} | "
            f"{a['total_trades_5_seasons']:,} | {a['total_gold_spent_5_seasons']:,} |"
        )

    for scen_name, _, _ in SCENARIOS:
        lines += [
            "",
            f"## 2. Per-Season Breakdown — `{scen_name}`",
            "",
            "| Season | Variant | Trades | Real Basket ROI | Real Gain / 100k Gold | Win Rate | MaxDD (Real) | Gold Spent | Final Gold | Subpaths (S1/S2/S3/NegSub) |",
            "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
        ]
        for r in [x for x in report["runs"] if x["gold_scenario"] == scen_name]:
            sp = r["subpath_counts"]
            sp_str = f"{sp['inv_output_sell_first']}/{sp['inv_input_craft']}/{sp['no_inv_craft']}/{sp['neg_spread_substitute']}"
            lines.append(
                f"| {r['league']} | `{r['variant']}` | {r['trades_executed']} | {_pct(r['real_basket_roi'])} | "
                f"{r['real_basket_gain_per_100k_gold']:+.2f} | {_pct(r['win_rate'])} | {_pct(r['max_drawdown_real'])} | "
                f"{r['total_gold_spent']:,} | {r['final_gold_balance']:,} | `{sp_str}` |"
            )

    lines.append("")
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description="Run Stage 1 5-season ablation study.")
    parser.add_argument("--parquet-dir", default="research/data/parquet")
    parser.add_argument("--config-dir", default="config/domain")
    parser.add_argument("--out-dir", default="docs/research")
    parser.add_argument("--only", default="")
    args = parser.parse_args()
    only = [x.strip() for x in args.only.split(",") if x.strip()] or None
    run_stage1_ablation(
        parquet_dir=Path(args.parquet_dir),
        config_dir=Path(args.config_dir),
        out_dir=Path(args.out_dir),
        only_slugs=only,
    )


if __name__ == "__main__":
    main()
