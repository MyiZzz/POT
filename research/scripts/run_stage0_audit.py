#!/usr/bin/env python3
"""Stage 0 Unified Baseline Audit across all historical PoE2 seasons.

Runs:
  - Baseline A: Legacy POT recipe_3_to_1 (legacy prefix heuristic + legacy wear.ts ranking)
  - Baseline A': Verified deterministic recipes (splinters, liquid emotions, runes) + legacy wear.ts ranking
  - Baseline B: Legacy POT quant signals (regime-gated trend/mean-reversion, strictly LONG-ONLY)
Evaluated under:
  - Method #16: Receive-side per-unit gold fee schedule (and Ex vs Divine settlement comparison)
  - Method #25: 0h / 1h / 2h / 3h lag signal decay curve
  - Method #26: Multi-branch full-path simulator (full / partial+orphan / zero fill) + fixed basket real ROI
  - Method #27: Season-isolated Walk-Forward evaluation (zero state carry across league resets)
"""

from __future__ import annotations

import argparse
import dataclasses
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from pot_research.baseline import (
    generate_quant_long_only_baseline_decisions,
    generate_recipe_baseline_decisions,
)
from pot_research.gold_fees import GoldFeeSchedule
from pot_research.recipes import resolve_legacy_pot_prefix_recipes, resolve_verified_deterministic_recipes
from pot_research.simulator import BacktestSummary, LeagueMarketPanel, evaluate_decision_stream


def run_stage0_audit(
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

    all_runs: list[dict[str, Any]] = []
    decay_runs: list[dict[str, Any]] = []
    settlement_runs: list[dict[str, Any]] = []
    league_diagnostics: list[dict[str, Any]] = []

    for season in seasons:
        slug = season["slug"]
        league_dir = parquet_dir / f"league={slug}"
        if not (league_dir / "market_hourly.parquet").exists():
            print(f"[WARN] Missing parquet for {slug}; skipping.")
            continue

        panel = LeagueMarketPanel.from_parquet_dir(league_dir, risk_cfg)
        verified_recipes = resolve_verified_deterministic_recipes(recipes_cfg_path, panel.assets_records)
        legacy_recipes = resolve_legacy_pot_prefix_recipes(panel.assets_records)
        misclassified_count = sum(1 for r in legacy_recipes if r.verified == "legacy_probabilistic_misclassified")

        league_diagnostics.append(
            {
                "slug": slug,
                "league": panel.league,
                "hours": len(panel.hours),
                "assets": len(panel.asset_ids),
                "verified_deterministic_recipes": len(verified_recipes),
                "legacy_prefix_recipes": len(legacy_recipes),
                "legacy_misclassified_probabilistic_recipes": misclassified_count,
                "basket_inflation_ratio": round(float(panel.basket_index[-1] / panel.basket_index[0]), 3),
            }
        )

        # Generate decisions once per strategy using strictly B_{t-1}
        dec_legacy_recipe = generate_recipe_baseline_decisions(
            panel, legacy_recipes, risk_cfg, exclude_misclassified_probabilistic=False
        )
        dec_verified_recipe = generate_recipe_baseline_decisions(
            panel, verified_recipes, risk_cfg, exclude_misclassified_probabilistic=False
        )
        dec_quant_long = generate_quant_long_only_baseline_decisions(panel, risk_cfg, hold_hours=24)

        strategies = [
            ("baseline_legacy_recipe_3to1", dec_legacy_recipe),
            ("baseline_verified_recipe_legacy_rank", dec_verified_recipe),
            ("baseline_legacy_quant_long_24h", dec_quant_long),
        ]

        # 1. Standard delay=1h evaluation across both gold_abundant and gold_constrained accounts
        for strat_name, decs in strategies:
            for profile in ("gold_abundant", "gold_constrained"):
                summary, _ = evaluate_decision_stream(
                    panel,
                    decs,
                    fee_schedule,
                    risk_cfg,
                    strategy_name=strat_name,
                    account_profile=profile,
                    delay_hours=1,
                    recipe_exit_lag_hours=0,
                    gold_multiplier=1.0,
                    settlement_asset_id="exalted",
                )
                all_runs.append(dataclasses.asdict(summary))

            # 2. Method #25: 0h / 1h / 2h / 3h delay decay curve (on gold_abundant to isolate latency alpha decay)
            for delay_h in (0, 1, 2, 3):
                summary, _ = evaluate_decision_stream(
                    panel,
                    decs,
                    fee_schedule,
                    risk_cfg,
                    strategy_name=strat_name,
                    account_profile="gold_abundant",
                    delay_hours=delay_h,
                    recipe_exit_lag_hours=0,
                    gold_multiplier=1.0,
                    settlement_asset_id="exalted",
                )
                decay_runs.append(dataclasses.asdict(summary))

        # 3. Settlement currency gold-trap comparison on verified recipes (Exalted vs Chaos vs Divine exit leg)
        for settle_id in ("exalted", "chaos", "divine"):
            summary, _ = evaluate_decision_stream(
                panel,
                dec_verified_recipe,
                fee_schedule,
                risk_cfg,
                strategy_name="baseline_verified_recipe_legacy_rank",
                account_profile="gold_constrained",
                delay_hours=1,
                recipe_exit_lag_hours=0,
                gold_multiplier=1.0,
                settlement_asset_id=settle_id,
            )
            settlement_runs.append(dataclasses.asdict(summary))

    report = {
        "schema_version": "1.0.0",
        "stage": "stage-0-baseline-audit",
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "gold_fee_schedule_version": fee_schedule.version,
        "league_diagnostics": league_diagnostics,
        "standard_1h_runs": all_runs,
        "lag_decay_curve_runs": decay_runs,
        "settlement_gold_comparison": settlement_runs,
    }

    out_dir.mkdir(parents=True, exist_ok=True)
    json_path = out_dir / "stage0_baseline_audit.json"
    md_path = out_dir / "stage0_baseline_audit.md"
    json_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    md_path.write_text(render_markdown_report(report), encoding="utf-8")
    print(f"Wrote Stage 0 JSON report -> {json_path}")
    print(f"Wrote Stage 0 Markdown report -> {md_path}")
    return report


def _pct(x: float) -> str:
    return f"{x * 100:+.1f}%"


def render_markdown_report(report: dict[str, Any]) -> str:
    lines: list[str] = [
        "# Stage 0 Baseline Audit Report (Unified 1H Lag + Receive-Side Gold Referee)",
        "",
        f"- Generated UTC: `{report['generated_at_utc']}`",
        f"- Gold Fee Schedule: `{report['gold_fee_schedule_version']}` (receive-side per-unit, no refund on cancel)",
        "- Clock Constraint: Decision at hour `t` uses strictly `<= B_{t-1}`; standard fill executes at `B_{t+1}` with directional slippage + 3 execution branches (`full`, `partial+orphan`, `zero`).",
        "",
        "## 1. Historical Dataset & Recipe Diagnostics (5 Seasons)",
        "",
        "| Season | Hours | Assets | Verified Det. Recipes | Legacy Prefix Guesses | Misclassified Prob. | Basket Inflation (End/Start Ex) |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for d in report["league_diagnostics"]:
        lines.append(
            f"| {d['league']} | {d['hours']:,} | {d['assets']} | {d['verified_deterministic_recipes']} | "
            f"{d['legacy_prefix_recipes']} | {d['legacy_misclassified_probabilistic_recipes']} | {d['basket_inflation_ratio']}x |"
        )

    lines += [
        "",
        "## 2. Standard 1H-Lag Baseline Performance (`gold_abundant` vs `gold_constrained`)",
        "",
        "| Season | Strategy | Account | Trades | Gold Blocked | Real Basket ROI | Nominal Ex ROI | Full-Fill-Only Real ROI | Win Rate | Total Gold | Ex / 10k Gold | Legacy/True Gold | MaxDD (Real) |",
        "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for r in report["standard_1h_runs"]:
        lines.append(
            f"| {r['league']} | `{r['strategy_name']}` | `{r['account_profile']}` | {r['trades_executed']} | "
            f"{r['trades_blocked_by_gold']} | {_pct(r['real_basket_roi'])} | {_pct(r['nominal_net_roi'])} | "
            f"{_pct(r['full_fill_only_real_basket_roi'])} | {_pct(r['win_rate'])} | {r['total_gold_spent']:,} | "
            f"{r['ex_per_10k_gold']:.2f} | {r['legacy_vs_true_gold_ratio']:.2f}x | {_pct(r['max_drawdown_real'])} |"
        )

    lines += [
        "",
        "## 3. Method #25: 0h / 1h / 2h / 3h Latency Decay Curve (`gold_abundant`, Mean Trade ROI & Real Basket ROI)",
        "",
        "| Season | Strategy | 0h Obs Mean ROI | 1h Lag Mean ROI | 2h Lag Mean ROI | 3h Lag Mean ROI | 0h Real ROI | 1h Real ROI | 2h Real ROI | 3h Real ROI |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    grouped: dict[tuple[str, str], dict[int, dict[str, Any]]] = {}
    for r in report["lag_decay_curve_runs"]:
        grouped.setdefault((r["league"], r["strategy_name"]), {})[r["delay_hours"]] = r
    for (league, strat), by_d in grouped.items():
        m = [by_d.get(h, {}).get("mean_trade_roi", 0.0) for h in (0, 1, 2, 3)]
        rr = [by_d.get(h, {}).get("real_basket_roi", 0.0) for h in (0, 1, 2, 3)]
        lines.append(
            f"| {league} | `{strat}` | {_pct(m[0])} | {_pct(m[1])} | {_pct(m[2])} | {_pct(m[3])} | "
            f"{_pct(rr[0])} | {_pct(rr[1])} | {_pct(rr[2])} | {_pct(rr[3])} |"
        )

    lines += [
        "",
        "## 4. Exalted Orb Gold Trap Test (`baseline_verified_recipe_legacy_rank`, `gold_constrained`)",
        "",
        "| Season | Exit Settlement | Trades Executed | Gold Blocked | Real Basket ROI | Total Gold Spent | Ex / 10k Gold |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: |",
    ]
    for r in report["settlement_gold_comparison"]:
        lines.append(
            f"| {r['league']} | `{r['settlement_asset_id']}` | {r['trades_executed']} | {r['trades_blocked_by_gold']} | "
            f"{_pct(r['real_basket_roi'])} | {r['total_gold_spent']:,} | {r['ex_per_10k_gold']:.2f} |"
        )

    lines.append("")
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description="Run Stage 0 unified Baseline audit.")
    parser.add_argument("--parquet-dir", default="research/data/parquet")
    parser.add_argument("--config-dir", default="config/domain")
    parser.add_argument("--out-dir", default="docs/research")
    parser.add_argument("--only", default="", help="Comma-separated season slugs")
    args = parser.parse_args()
    only = [x.strip() for x in args.only.split(",") if x.strip()] or None
    run_stage0_audit(
        parquet_dir=Path(args.parquet_dir),
        config_dir=Path(args.config_dir),
        out_dir=Path(args.out_dir),
        only_slugs=only,
    )


if __name__ == "__main__":
    main()
