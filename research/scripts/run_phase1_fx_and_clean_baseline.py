#!/usr/bin/env python3
"""Phase 1 (Bridge to Stage 3):
  1. Method #4: Full-graph Huber robust FX valuation, LOO anomaly detection & low-gold FX routing
     on Forbidden Rites peak (612 nodes / 1,457 pairs) and Standard live (777 pairs).
  2. S1b_clean Baseline Lock: 5-season ablation stripping unprofitable thin runes & adding Method #22 MAD guard.
"""

from __future__ import annotations

import dataclasses
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import polars as pl

from pot_research.gold_fees import GoldFeeSchedule
from pot_research.huber_fx import (
    build_directed_fx_edges_from_parquet,
    find_lowest_friction_fx_routes,
    fit_huber_fx_network,
)
from pot_research.recipes import resolve_verified_deterministic_recipes
from pot_research.risk_guard import compute_hourly_tod_mad_anomalies
from pot_research.simulator import LeagueMarketPanel
from pot_research.stage1_engine import run_stage1_variant

CORE_CLEAN_FAMILIES = {"delirium_emotion_3to1", "splinter_combine", "shard_combine"}


def main() -> None:
    cfg_dir = Path("config/domain")
    pq_dir = Path("research/data/parquet")
    out_dir = Path("docs/research")
    out_dir.mkdir(parents=True, exist_ok=True)

    seasons_cfg = json.loads((cfg_dir / "seasons.json").read_text(encoding="utf-8"))
    risk_cfg = json.loads((cfg_dir / "risk_limits.v1.json").read_text(encoding="utf-8"))
    fee_schedule = GoldFeeSchedule.from_file(cfg_dir / "gold_fee_schedule.v1.json")
    recipes_path = cfg_dir / "recipes.v1.json"

    # --- Part 1: Method #4 Huber FX Valuation & Low-Gold Routing ---
    df_pairs = pl.read_parquet(pq_dir / "exchange_pairs_snapshot.parquet")
    fx_reports: list[dict[str, Any]] = []

    for slug, sample_queries in [
        (
            "forbidden-rites-peak-20260908",
            [
                ("concentrated-liquid-isolation", "concentrated-liquid-suffering", 2.0),
                ("breachstone", "breach-splinter", 3.0),
                ("omen-of-light", "divine", 2.0),
                ("divine", "chaos", 5.0),
                ("simulacrum", "exalted", 2.0),
            ],
        ),
        (
            "standard",
            [
                ("omen-of-light", "omen-of-whittling", 1.0),
                ("mirror", "chaos", 1.0),
                ("divine", "chaos", 5.0),
            ],
        ),
    ]:
        edges = build_directed_fx_edges_from_parquet(df_pairs, slug, min_volume_ex=10.0)
        fit = fit_huber_fx_network(edges, slug, anchor_id="exalted", delta=0.05, top_anomalies=12)
        route_benchmarks: list[dict[str, Any]] = []
        for f_id, t_id, qty in sample_queries:
            opts = find_lowest_friction_fx_routes(fit, f_id, t_id, qty, fee_schedule, lambda_ex_per_gold=0.001)
            if opts:
                route_benchmarks.append(
                    {
                        "query": f"{qty:g}x {f_id} -> {t_id}",
                        "best_route": dataclasses.asdict(opts[0]),
                        "worst_route": dataclasses.asdict(opts[-1]),
                        "gold_saved_vs_worst": opts[-1].total_gold - opts[0].total_gold,
                        "all_options": [dataclasses.asdict(o) for o in opts],
                    }
                )
        fx_reports.append(
            {
                "slug": slug,
                "node_count": fit.node_count,
                "undirected_edge_count": fit.edge_count,
                "divine_fair_ex": round(fit.fair_prices_ex.get("divine", 0.0), 3),
                "chaos_fair_ex": round(fit.fair_prices_ex.get("chaos", 0.0), 3),
                "hub_deviations_pct": fit.hub_deviations_pct,
                "top_anomalies": [dataclasses.asdict(a) for a in fit.top_anomalies],
                "route_benchmarks": route_benchmarks,
            }
        )

    # --- Part 2: S1b_clean 5-Season Ablation ---
    scenarios = [
        ("mapping_50k_per_day", 150_000.0, 50_000.0 / 24.0),
        ("zero_income_2m", 2_000_000.0, 0.0),
    ]
    s1b_runs: list[dict[str, Any]] = []
    for s in seasons_cfg["seasons"]:
        panel = LeagueMarketPanel.from_parquet_dir(pq_dir / f"league={s['slug']}", risk_cfg)
        all_recipes = resolve_verified_deterministic_recipes(recipes_path, panel.assets_records)
        clean_recipes = [r for r in all_recipes if r.family in CORE_CLEAN_FAMILIES]
        mad_mask, _ = compute_hourly_tod_mad_anomalies(panel.prices, panel.vol_ex, panel.hours)

        for scen_name, init_gold, hourly_gold in scenarios:
            for label, recs, mask in [
                ("S1b_all_42_recipes", all_recipes, None),
                ("S1b_clean_12_no_runes", clean_recipes, None),
                ("S1b_clean_plus_mad22", clean_recipes, mad_mask),
            ]:
                res = run_stage1_variant(
                    panel,
                    recs,
                    fee_schedule,
                    risk_cfg,
                    variant="S1b_plus_gold_scheduler_17_18_19",
                    gold_scenario=scen_name,
                    initial_capital_ex=1000.0,
                    initial_gold=init_gold,
                    hourly_gold_income=hourly_gold,
                    anomaly_mask=mask,
                )
                row = dataclasses.asdict(res)
                row["variant"] = label
                s1b_runs.append(row)

    aggregates: list[dict[str, Any]] = []
    for scen_name, _, _ in scenarios:
        for label in ("S1b_all_42_recipes", "S1b_clean_12_no_runes", "S1b_clean_plus_mad22"):
            grp = [r for r in s1b_runs if r["gold_scenario"] == scen_name and r["variant"] == label]
            n = len(grp)
            aggregates.append(
                {
                    "gold_scenario": scen_name,
                    "variant": label,
                    "mean_real_basket_roi": round(sum(r["real_basket_roi"] for r in grp) / n, 4),
                    "median_real_basket_roi": round(sorted(r["real_basket_roi"] for r in grp)[n // 2], 4),
                    "mean_real_gain_per_100k_gold": round(sum(r["real_basket_gain_per_100k_gold"] for r in grp) / n, 3),
                    "mean_win_rate": round(sum(r["win_rate"] for r in grp) / n, 4),
                    "mean_max_dd_real": round(sum(r["max_drawdown_real"] for r in grp) / n, 4),
                    "total_trades_5_seasons": sum(r["trades_executed"] for r in grp),
                }
            )

    payload = {
        "schema_version": "1.0.0",
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "huber_fx_reports": fx_reports,
        "s1b_clean_aggregates": aggregates,
        "s1b_clean_runs": s1b_runs,
    }
    (out_dir / "phase1_huber_fx_and_s1b_clean.json").write_text(json.dumps(payload, indent=2), encoding="utf-8")
    md = render_markdown(payload)
    (out_dir / "phase1_huber_fx_and_s1b_clean.md").write_text(md, encoding="utf-8")
    print(md)


def _pct(x: float) -> str:
    return f"{x * 100:+.1f}%"


def render_markdown(payload: dict[str, Any]) -> str:
    lines = [
        "# Phase 1 Report: Method #4 Huber FX Valuation & S1b_clean Baseline Lock",
        "",
        f"- Generated UTC: `{payload['generated_at_utc']}`",
        "",
        "## 1. Method #4: Multi-Currency Exchange Network Huber Log-Fit & Low-Gold FX Routing",
        "",
    ]
    for fx in payload["huber_fx_reports"]:
        lines += [
            f"### Network: `{fx['slug']}` ({fx['node_count']} connected nodes, {fx['undirected_edge_count']} pairs)",
            f"- Huber Fair Prices: `Divine = {fx['divine_fair_ex']} Ex`, `Chaos = {fx['chaos_fair_ex']} Ex`",
            f"- Direct vs Network Fair Deviation: `{fx['hub_deviations_pct']}`",
            "",
            "**Top Leave-One-Edge-Out Mispriced / Anomalous Edges:**",
            "",
            "| Pair | Obs Rate | Fitted Rate | Full Resid | LOO Resid | Volume (Ex) |",
            "| --- | ---: | ---: | ---: | ---: | ---: |",
        ]
        for a in fx["top_anomalies"][:8]:
            lines.append(
                f"| `{a['from_name']} -> {a['to_name']}` | {a['observed_rate']:.4g} | {a['fitted_rate']:.4g} | "
                f"{a['residual_pct']:+.2f}% | {a['loo_residual_pct']:+.2f}% | {a['volume_ex']:,.0f} |"
            )
        lines += [
            "",
            "**Low-Gold FX Hub Routing Comparisons (`lambda = 0.001 Ex/Gold`):**",
            "",
            "| Conversion Query | Best Path | Best Gold | Best Friction (Ex) | Worst Path | Worst Gold | Gold Saved |",
            "| --- | --- | ---: | ---: | --- | ---: | ---: |",
        ]
        for rb in fx["route_benchmarks"]:
            b, w = rb["best_route"], rb["worst_route"]
            lines.append(
                f"| `{rb['query']}` | `{' -> '.join(b['path'])}` | {b['total_gold']:,} | {b['total_friction_ex']:.2f} | "
                f"`{' -> '.join(w['path'])}` | {w['total_gold']:,} | {rb['gold_saved_vs_worst']:,} |"
            )
        lines.append("")

    lines += [
        "## 2. S1b_clean Baseline Lock (5-Season Ablation: Stripping Thin Runes + Adding Method #22 MAD Guard)",
        "",
        "| Gold Scenario | Variant | Mean Real Basket ROI | Median Real Basket ROI | Real Gain / 100k Gold | Mean Win Rate | Mean MaxDD (Real) | 5-Season Trades |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for a in payload["s1b_clean_aggregates"]:
        lines.append(
            f"| `{a['gold_scenario']}` | `{a['variant']}` | {_pct(a['mean_real_basket_roi'])} | "
            f"{_pct(a['median_real_basket_roi'])} | {a['mean_real_gain_per_100k_gold']:+.2f} | "
            f"{_pct(a['mean_win_rate'])} | {_pct(a['mean_max_dd_real'])} | {a['total_trades_5_seasons']:,} |"
        )

    lines += [
        "",
        "### Per-Season Detail (`mapping_50k_per_day`)",
        "",
        "| Season | Variant | Trades | Real Basket ROI | Real Gain / 100k Gold | Win Rate | MaxDD (Real) |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: |",
    ]
    for r in [x for x in payload["s1b_clean_runs"] if x["gold_scenario"] == "mapping_50k_per_day"]:
        lines.append(
            f"| {r['league']} | `{r['variant']}` | {r['trades_executed']} | {_pct(r['real_basket_roi'])} | "
            f"{r['real_basket_gain_per_100k_gold']:+.2f} | {_pct(r['win_rate'])} | {_pct(r['max_drawdown_real'])} |"
        )
    lines.append("")
    return "\n".join(lines)


if __name__ == "__main__":
    main()
