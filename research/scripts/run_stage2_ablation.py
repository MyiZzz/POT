#!/usr/bin/env python3
"""Stage 2 Ablation Study across all 5 historical PoE2 seasons.

Compares:
  - S1b_champion_recipe_ref         : Stage 1 champion (deterministic recipes + #17/#18/#19)
  - S2a_pairs_raw_no_guard          : Method #5+#9 (fixed OLS pairs, no #8 OU decay, no #10 Kalman, no #22-#24 risk)
  - S2b_pairs_full_8_9_10_22_23_24  : Method #5+#8+#9+#10+#22+#23+#24 (OU blind-zone + rate-limited Kalman + hard risk)
  - S2c_xs_reversion_raw            : Method #6 cross-sectional factor residual reversion (no #22/#24 risk)
  - S2d_xs_reversion_guarded        : Method #6 + #22 MAD anomaly + #24 stress sizing & season-end shrink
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
from pot_research.risk_guard import compute_hourly_tod_mad_anomalies
from pot_research.simulator import LeagueMarketPanel
from pot_research.stage2_engine import (
    run_pairs_strategy,
    run_stage1_champion_as_stage2,
    run_xs_reversion_strategy,
)

SCENARIOS = [
    ("mapping_50k_per_day", 150_000.0, 50_000.0 / 24.0),
    ("zero_income_2m", 2_000_000.0, 0.0),
]

VARIANTS = [
    "S1b_champion_recipe_ref",
    "S2a_pairs_raw_no_guard",
    "S2b_pairs_full_8_9_10_22_23_24",
    "S2c_xs_reversion_raw",
    "S2d_xs_reversion_guarded",
]


def run_stage2_ablation(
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
        # Compute Method #22 causal time-of-day MAD anomalies once per season
        anomaly_mask, _ = compute_hourly_tod_mad_anomalies(panel.prices, panel.vol_ex, panel.hours)

        for scen_name, init_gold, hourly_gold in SCENARIOS:
            runs.append(
                dataclasses.asdict(
                    run_stage1_champion_as_stage2(
                        panel, recipes, fee_schedule, risk_cfg,
                        gold_scenario=scen_name, initial_gold=init_gold, hourly_gold_income=hourly_gold,
                    )
                )
            )
            runs.append(
                dataclasses.asdict(
                    run_pairs_strategy(
                        panel, fee_schedule, risk_cfg,
                        variant="S2a_pairs_raw_no_guard", gold_scenario=scen_name,
                        use_ou_filter=False, use_kalman=False, use_hard_risk=False,
                        anomaly_mask=anomaly_mask, initial_gold=init_gold, hourly_gold_income=hourly_gold,
                    )
                )
            )
            runs.append(
                dataclasses.asdict(
                    run_pairs_strategy(
                        panel, fee_schedule, risk_cfg,
                        variant="S2b_pairs_full_8_9_10_22_23_24", gold_scenario=scen_name,
                        use_ou_filter=True, use_kalman=True, use_hard_risk=True,
                        anomaly_mask=anomaly_mask, initial_gold=init_gold, hourly_gold_income=hourly_gold,
                    )
                )
            )
            runs.append(
                dataclasses.asdict(
                    run_xs_reversion_strategy(
                        panel, fee_schedule, risk_cfg,
                        variant="S2c_xs_reversion_raw", gold_scenario=scen_name,
                        use_hard_risk=False, anomaly_mask=anomaly_mask,
                        initial_gold=init_gold, hourly_gold_income=hourly_gold,
                    )
                )
            )
            runs.append(
                dataclasses.asdict(
                    run_xs_reversion_strategy(
                        panel, fee_schedule, risk_cfg,
                        variant="S2d_xs_reversion_guarded", gold_scenario=scen_name,
                        use_hard_risk=True, anomaly_mask=anomaly_mask,
                        initial_gold=init_gold, hourly_gold_income=hourly_gold,
                    )
                )
            )

    aggregates: list[dict[str, Any]] = []
    for scen_name, _, _ in SCENARIOS:
        for variant in VARIANTS:
            grp = [r for r in runs if r["gold_scenario"] == scen_name and r["variant"] == variant]
            if not grp:
                continue
            n = len(grp)
            aggregates.append(
                {
                    "gold_scenario": scen_name,
                    "variant": variant,
                    "leagues": n,
                    "mean_real_basket_roi": round(sum(r["real_basket_roi"] for r in grp) / n, 4),
                    "median_real_basket_roi": round(sorted(r["real_basket_roi"] for r in grp)[n // 2], 4),
                    "mean_real_calmar": round(sum(r["real_calmar"] for r in grp) / n, 3),
                    "mean_real_sharpe": round(sum(r["real_sharpe_hourly_ann"] for r in grp) / n, 3),
                    "mean_real_gain_per_100k_gold": round(sum(r["real_basket_gain_per_100k_gold"] for r in grp) / n, 3),
                    "mean_win_rate": round(sum(r["win_rate"] for r in grp) / n, 4),
                    "mean_max_dd_real": round(sum(r["max_drawdown_real"] for r in grp) / n, 4),
                    "total_trades_5_seasons": sum(r["trades_executed"] for r in grp),
                    "total_gold_spent_5_seasons": sum(r["total_gold_spent"] for r in grp),
                    "total_stop_losses": sum(r["stop_losses"] for r in grp),
                    "total_cusum_breaks": sum(r["cusum_breaks"] for r in grp),
                    "total_anomaly_skips": sum(r["anomaly_skips"] for r in grp),
                    "total_ou_skips": sum(r["ou_filter_skips"] for r in grp),
                }
            )

    report = {
        "schema_version": "1.0.0",
        "stage": "stage-2-stat-arb-and-black-swan-risk-ablation",
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "gold_fee_schedule_version": fee_schedule.version,
        "cross_season_aggregates": aggregates,
        "runs": runs,
    }

    out_dir.mkdir(parents=True, exist_ok=True)
    json_path = out_dir / "stage2_ablation_report.json"
    md_path = out_dir / "stage2_ablation_report.md"
    json_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    md_path.write_text(render_markdown(report), encoding="utf-8")
    print(f"Wrote Stage 2 JSON -> {json_path}")
    print(f"Wrote Stage 2 Markdown -> {md_path}")
    return report


def _pct(x: float) -> str:
    return f"{x * 100:+.1f}%"


def render_markdown(report: dict[str, Any]) -> str:
    lines = [
        "# Stage 2 Ablation Study Report (Slow Pairs #5/#8/#9/#10 + XS Reversion #6 + Black-Swan Risk #22/#23/#24)",
        "",
        f"- Generated UTC: `{report['generated_at_utc']}`",
        f"- Gold Fee Schedule: `{report['gold_fee_schedule_version']}` (receive-side per-unit, no refund on cancel)",
        "- Clock: Strictly causal `<= B_{t-1}` signals -> `B_{t+1}` execution with directional slippage & basket reserve across 5 seasons.",
        "",
        "## 1. Cross-Season Ablation Summary (5-Season Mean / Median)",
        "",
        "| Gold Scenario | Variant | Mean Real ROI | Median Real ROI | Mean Calmar | Mean Sharpe | Gain / 100k Gold | Mean Win Rate | Mean MaxDD | 5-Season Trades | Gold Spent | Stops / CUSUM / AnomSkips / OUSkips |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
    ]
    for a in report["cross_season_aggregates"]:
        guards = f"{a['total_stop_losses']} / {a['total_cusum_breaks']} / {a['total_anomaly_skips']} / {a['total_ou_skips']}"
        lines.append(
            f"| `{a['gold_scenario']}` | `{a['variant']}` | {_pct(a['mean_real_basket_roi'])} | "
            f"{_pct(a['median_real_basket_roi'])} | {a['mean_real_calmar']:.2f} | {a['mean_real_sharpe']:.2f} | "
            f"{a['mean_real_gain_per_100k_gold']:+.2f} | {_pct(a['mean_win_rate'])} | {_pct(a['mean_max_dd_real'])} | "
            f"{a['total_trades_5_seasons']:,} | {a['total_gold_spent_5_seasons']:,} | `{guards}` |"
        )

    for scen_name, _, _ in SCENARIOS:
        lines += [
            "",
            f"## 2. Per-Season Breakdown — `{scen_name}`",
            "",
            "| Season | Variant | Trades | Real Basket ROI | Calmar | Gain / 100k Gold | Win Rate | Mean Trade ROI | P10 Trade ROI | MaxDD | Gold Spent |",
            "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
        ]
        for r in [x for x in report["runs"] if x["gold_scenario"] == scen_name]:
            lines.append(
                f"| {r['league']} | `{r['variant']}` | {r['trades_executed']} | {_pct(r['real_basket_roi'])} | "
                f"{r['real_calmar']:.2f} | {r['real_basket_gain_per_100k_gold']:+.2f} | {_pct(r['win_rate'])} | "
                f"{_pct(r['mean_trade_real_roi'])} | {_pct(r['p10_trade_real_roi'])} | {_pct(r['max_drawdown_real'])} | "
                f"{r['total_gold_spent']:,} |"
            )

    lines.append("")
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description="Run Stage 2 5-season ablation study.")
    parser.add_argument("--parquet-dir", default="research/data/parquet")
    parser.add_argument("--config-dir", default="config/domain")
    parser.add_argument("--out-dir", default="docs/research")
    parser.add_argument("--only", default="")
    args = parser.parse_args()
    only = [x.strip() for x in args.only.split(",") if x.strip()] or None
    run_stage2_ablation(
        parquet_dir=Path(args.parquet_dir),
        config_dir=Path(args.config_dir),
        out_dir=Path(args.out_dir),
        only_slugs=only,
    )


if __name__ == "__main__":
    main()
