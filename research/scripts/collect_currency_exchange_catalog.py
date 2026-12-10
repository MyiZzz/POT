#!/usr/bin/env python3
"""Collect the complete poe2scout Currency Exchange catalog (all 17 categories),
Standard league 1H history, live bilateral SnapshotPairs across all softcore leagues,
and peak Forbidden Rites SnapshotPairs from local cache into normalized Parquet + SSOT JSON + Markdown report.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import math
import time
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import quote

import httpx
import polars as pl

from fetch_poe2scout_history import (
    BASE_URL,
    USER_AGENT,
    fetch_json_retry,
    fetch_season,
    sha256_file,
)


async def fetch_league_catalog_snapshot(
    client: httpx.AsyncClient,
    league: str,
    slug: str,
    semaphore: asyncio.Semaphore,
) -> dict[str, Any]:
    """Fetch live Categories, ReferenceCurrencies, ExchangeSnapshot, Currency items, and bilateral SnapshotPairs."""
    lg = quote(league)
    cats_raw = await fetch_json_retry(client, f"{BASE_URL}/poe2/Leagues/{lg}/Items/Categories", semaphore)
    refs_raw = await fetch_json_retry(client, f"{BASE_URL}/poe2/Leagues/{lg}/ReferenceCurrencies", semaphore)
    snap_raw = await fetch_json_retry(client, f"{BASE_URL}/poe2/Leagues/{lg}/ExchangeSnapshot", semaphore)
    pairs_raw = await fetch_json_retry(client, f"{BASE_URL}/poe2/Leagues/{lg}/SnapshotPairs", semaphore)

    currency_cats: list[dict[str, Any]] = []
    if isinstance(cats_raw, dict):
        for c in cats_raw.get("CurrencyCategories") or []:
            if isinstance(c, dict) and isinstance(c.get("ApiId"), str):
                currency_cats.append(
                    {
                        "api_id": c["ApiId"].strip(),
                        "label": str(c.get("Label") or c["ApiId"]).strip(),
                        "icon": str(c.get("Icon") or "").strip(),
                    }
                )

    # Fetch rich item metadata across all currency categories
    items_meta: dict[str, dict[str, Any]] = {}
    for cat in currency_cats:
        cat_id = cat["api_id"]
        page = 1
        pages = 1
        while page <= pages:
            url = f"{BASE_URL}/poe2/Leagues/{lg}/Currencies/ByCategory?Category={quote(cat_id)}&Page={page}&PerPage=250"
            data = await fetch_json_retry(client, url, semaphore)
            if not isinstance(data, dict):
                break
            pages = max(1, min(25, int(data.get("Pages") or 1)))
            for raw in data.get("Items") or []:
                if not isinstance(raw, dict):
                    continue
                aid = raw.get("ApiId")
                if not isinstance(aid, str) or not aid.strip():
                    continue
                aid_clean = aid.strip()
                items_meta[aid_clean] = {
                    "asset_id": aid_clean,
                    "item_id": raw.get("ItemId"),
                    "currency_item_id": raw.get("CurrencyItemId"),
                    "currency_category_id": raw.get("CurrencyCategoryId"),
                    "asset_name": str(raw.get("Text") or aid_clean).strip(),
                    "category": str(raw.get("CategoryApiId") or cat_id).strip(),
                    "base_item_type_id": raw.get("BaseItemTypeId"),
                    "icon_url": raw.get("IconUrl"),
                    "current_price_ex": float(raw["CurrentPrice"]) if isinstance(raw.get("CurrentPrice"), (int, float)) else None,
                    "current_quantity": float(raw["CurrentQuantity"]) if isinstance(raw.get("CurrentQuantity"), (int, float)) else None,
                }
            page += 1

    # Normalize bilateral SnapshotPairs (preserving full CurrencyOneData & CurrencyTwoData!)
    captured_at = datetime.now(timezone.utc).isoformat()
    snapshot_epoch = snap_raw.get("Epoch") if isinstance(snap_raw, dict) else None
    pair_rows: list[dict[str, Any]] = []
    if isinstance(pairs_raw, list):
        for p in pairs_raw:
            if not isinstance(p, dict):
                continue
            c1 = p.get("CurrencyOne") or {}
            c2 = p.get("CurrencyTwo") or {}
            d1 = p.get("CurrencyOneData") or {}
            d2 = p.get("CurrencyTwoData") or {}
            a1 = c1.get("ApiId")
            a2 = c2.get("ApiId")
            if not isinstance(a1, str) or not isinstance(a2, str):
                continue
            p1 = float(d1.get("RelativePrice") or 0.0)
            p2 = float(d2.get("RelativePrice") or 0.0)
            pair_rows.append(
                {
                    "league": league,
                    "slug": slug,
                    "snapshot_source": "live_api",
                    "captured_at": captured_at,
                    "snapshot_epoch": int(snapshot_epoch) if isinstance(snapshot_epoch, int) else None,
                    "pair_id": p.get("CurrencyExchangeSnapshotPairId"),
                    "c1_asset_id": a1.strip(),
                    "c1_item_id": c1.get("ItemId"),
                    "c1_currency_item_id": c1.get("CurrencyItemId"),
                    "c1_name": str(c1.get("Text") or a1).strip(),
                    "c1_category": str(c1.get("CategoryApiId") or "unknown").strip(),
                    "c2_asset_id": a2.strip(),
                    "c2_item_id": c2.get("ItemId"),
                    "c2_currency_item_id": c2.get("CurrencyItemId"),
                    "c2_name": str(c2.get("Text") or a2).strip(),
                    "c2_category": str(c2.get("CategoryApiId") or "unknown").strip(),
                    "pair_volume_ex": float(p.get("Volume") or 0.0),
                    "c1_relative_price_ex": p1 if p1 > 0 else None,
                    "c2_relative_price_ex": p2 if p2 > 0 else None,
                    "c1_value_traded_ex": float(d1.get("ValueTraded") or 0.0),
                    "c2_value_traded_ex": float(d2.get("ValueTraded") or 0.0),
                    "c1_volume_traded": float(d1.get("VolumeTraded") or 0.0),
                    "c2_volume_traded": float(d2.get("VolumeTraded") or 0.0),
                    "c1_stock_value_ex": float(d1.get("StockValue") or 0.0),
                    "c2_stock_value_ex": float(d2.get("StockValue") or 0.0),
                    "c1_highest_stock": float(d1.get("HighestStock") or 0.0),
                    "c2_highest_stock": float(d2.get("HighestStock") or 0.0),
                }
            )

    ref_ids = []
    if isinstance(refs_raw, list):
        for r in refs_raw:
            if isinstance(r, dict) and isinstance(r.get("ApiId"), str):
                ref_ids.append(
                    {
                        "asset_id": r["ApiId"].strip(),
                        "name": str(r.get("Text") or r["ApiId"]).strip(),
                        "relative_price_ex": float(r.get("RelativePrice") or 0.0),
                    }
                )

    return {
        "league": league,
        "slug": slug,
        "currency_categories": currency_cats,
        "reference_currencies": ref_ids,
        "exchange_snapshot": snap_raw if isinstance(snap_raw, dict) else None,
        "items_meta": items_meta,
        "pair_rows": pair_rows,
    }


def load_peak_cached_pairs(market_state_path: Path) -> list[dict[str, Any]]:
    """Also ingest peak-season Forbidden Rites SnapshotPairs preserved in data/market-state.json (1,457 pairs / 2,914 edges)."""
    if not market_state_path.exists():
        return []
    raw = json.loads(market_state_path.read_text(encoding="utf-8"))
    league = str(raw.get("league") or "Forbidden Rites")
    captured_at = str(raw.get("refreshedAt") or "")
    seen: set[tuple[str, str]] = set()
    rows: list[dict[str, Any]] = []
    for e in raw.get("exchangeEdges") or []:
        if not isinstance(e, dict):
            continue
        a1 = str(e.get("fromAssetId") or "").strip()
        a2 = str(e.get("toAssetId") or "").strip()
        if not a1 or not a2:
            continue
        pair_key = (min(a1, a2), max(a1, a2))
        if pair_key in seen:
            continue
        seen.add(pair_key)
        fmeta = e.get("fromMetadata") or {}
        tmeta = e.get("toMetadata") or {}
        rows.append(
            {
                "league": league,
                "slug": "forbidden-rites-peak-20260908",
                "snapshot_source": "cached_peak_snapshot",
                "captured_at": captured_at,
                "snapshot_epoch": None,
                "pair_id": None,
                "c1_asset_id": a1,
                "c1_item_id": fmeta.get("itemId"),
                "c1_currency_item_id": fmeta.get("currencyItemId"),
                "c1_name": str(e.get("fromAssetName") or a1),
                "c1_category": str(e.get("fromCategory") or "unknown"),
                "c2_asset_id": a2,
                "c2_item_id": tmeta.get("itemId"),
                "c2_currency_item_id": tmeta.get("currencyItemId"),
                "c2_name": str(e.get("toAssetName") or a2),
                "c2_category": str(e.get("toCategory") or "unknown"),
                "pair_volume_ex": float(e.get("volumeEx") or 0.0),
                "c1_relative_price_ex": float(e["fromPriceEx"]) if isinstance(e.get("fromPriceEx"), (int, float)) else None,
                "c2_relative_price_ex": float(e["toPriceEx"]) if isinstance(e.get("toPriceEx"), (int, float)) else None,
                "c1_value_traded_ex": None,
                "c2_value_traded_ex": None,
                "c1_volume_traded": float(e["fromVolumeTraded"]) if isinstance(e.get("fromVolumeTraded"), (int, float)) else None,
                "c2_volume_traded": float(e["toVolumeTraded"]) if isinstance(e.get("toVolumeTraded"), (int, float)) else None,
                "c1_stock_value_ex": None,
                "c2_stock_value_ex": None,
                "c1_highest_stock": float(e["fromHighestStock"]) if isinstance(e.get("fromHighestStock"), (int, float)) else (float(e["stock"]) if isinstance(e.get("stock"), (int, float)) else None),
                "c2_highest_stock": float(e["toHighestStock"]) if isinstance(e.get("toHighestStock"), (int, float)) else None,
            }
        )
    return rows


def classify_liquidity_tier(median_hourly_vol_ex: float, is_ref: bool) -> str:
    if is_ref:
        return "S_hub"
    if median_hourly_vol_ex >= 5000.0:
        return "A_high"
    if median_hourly_vol_ex >= 500.0:
        return "B_medium"
    if median_hourly_vol_ex >= 50.0:
        return "C_low"
    return "D_thin"


async def main_async(args: argparse.Namespace) -> None:
    parquet_dir = Path(args.parquet_dir)
    config_dir = Path(args.config_dir)
    docs_dir = Path(args.docs_dir)
    seasons_cfg = json.loads((config_dir / "seasons.json").read_text(encoding="utf-8"))
    gold_cfg = json.loads((config_dir / "gold_fee_schedule.v1.json").read_text(encoding="utf-8"))

    # All 5 historical softcore leagues + Standard
    all_softcore = [
        *seasons_cfg["seasons"],
        {
            "slug": "standard",
            "league": "Standard",
            "short_name": "standard",
            "order": 99,
            "mode": "softcore_permanent",
            "reset_boundary": False,
        },
    ]

    limits = httpx.Limits(max_connections=args.concurrency * 2, max_keepalive_connections=args.concurrency)
    timeout = httpx.Timeout(20.0, connect=10.0)
    semaphore = asyncio.Semaphore(args.concurrency)

    async with httpx.AsyncClient(
        headers={"User-Agent": USER_AGENT},
        limits=limits,
        timeout=timeout,
        follow_redirects=True,
    ) as client:
        # 1. Fetch Standard 1H history if missing (or --force)
        std_season = all_softcore[-1]
        std_summary = await fetch_season(client, std_season, parquet_dir, args.concurrency, args.force_standard)

        # 2. Fetch live catalog & bilateral SnapshotPairs across all 6 softcore leagues
        snapshots: dict[str, dict[str, Any]] = {}
        for s in all_softcore:
            print(f"[CATALOG] Fetching live categories & SnapshotPairs for {s['league']}...")
            snapshots[s["slug"]] = await fetch_league_catalog_snapshot(client, s["league"], s["slug"], semaphore)
            print(
                f"  -> {s['league']}: {len(snapshots[s['slug']]['currency_categories'])} cats, "
                f"{len(snapshots[s['slug']]['items_meta'])} items, "
                f"{len(snapshots[s['slug']]['pair_rows'])} live pairs"
            )

    # 3. Combine all SnapshotPairs (live 6 leagues + peak Forbidden Rites cache) into exchange_pairs_snapshot.parquet
    all_pair_rows: list[dict[str, Any]] = []
    for snap in snapshots.values():
        all_pair_rows.extend(snap["pair_rows"])
    peak_rows = load_peak_cached_pairs(Path("data/market-state.json"))
    all_pair_rows.extend(peak_rows)
    print(f"[PAIRS] Total normalized bilateral snapshot pair rows: {len(all_pair_rows):,} (including {len(peak_rows):,} peak Forbidden Rites pairs)")

    df_pairs = pl.DataFrame(
        all_pair_rows,
        schema={
            "league": pl.Utf8,
            "slug": pl.Utf8,
            "snapshot_source": pl.Utf8,
            "captured_at": pl.Utf8,
            "snapshot_epoch": pl.Int64,
            "pair_id": pl.Int64,
            "c1_asset_id": pl.Utf8,
            "c1_item_id": pl.Int64,
            "c1_currency_item_id": pl.Int64,
            "c1_name": pl.Utf8,
            "c1_category": pl.Utf8,
            "c2_asset_id": pl.Utf8,
            "c2_item_id": pl.Int64,
            "c2_currency_item_id": pl.Int64,
            "c2_name": pl.Utf8,
            "c2_category": pl.Utf8,
            "pair_volume_ex": pl.Float64,
            "c1_relative_price_ex": pl.Float64,
            "c2_relative_price_ex": pl.Float64,
            "c1_value_traded_ex": pl.Float64,
            "c2_value_traded_ex": pl.Float64,
            "c1_volume_traded": pl.Float64,
            "c2_volume_traded": pl.Float64,
            "c1_stock_value_ex": pl.Float64,
            "c2_stock_value_ex": pl.Float64,
            "c1_highest_stock": pl.Float64,
            "c2_highest_stock": pl.Float64,
        },
    ).sort(["slug", "pair_volume_ex"], descending=[False, True])

    pairs_parquet_path = parquet_dir / "exchange_pairs_snapshot.parquet"
    df_pairs.write_parquet(pairs_parquet_path, compression="zstd", compression_level=3)

    # 4. Aggregate 1H historical stats across all 6 leagues for every unique asset across all 17 categories
    hist_agg: dict[str, dict[str, Any]] = defaultdict(
        lambda: {
            "seasons": set(),
            "total_hourly_rows": 0,
            "median_vols": [],
            "median_prices": [],
            "latest_name": "",
            "latest_category": "",
            "item_id": None,
        }
    )

    for s in all_softcore:
        slug = s["slug"]
        m_path = parquet_dir / f"league={slug}" / "market_hourly.parquet"
        if not m_path.exists():
            continue
        df_m = pl.read_parquet(m_path)
        grouped = (
            df_m.group_by("asset_id")
            .agg(
                pl.len().alias("rows"),
                pl.col("price_ex").median().alias("med_price"),
                pl.col("volume_ex_proxy").median().alias("med_vol"),
                pl.col("asset_name").last().alias("name"),
                pl.col("category").last().alias("cat"),
                pl.col("item_id").last().alias("item_id"),
            )
            .to_dicts()
        )
        for g in grouped:
            aid = str(g["asset_id"])
            rec = hist_agg[aid]
            rec["seasons"].add(slug)
            rec["total_hourly_rows"] += int(g["rows"])
            if g["med_vol"] is not None and math.isfinite(float(g["med_vol"])):
                rec["median_vols"].append(float(g["med_vol"]))
            if g["med_price"] is not None and math.isfinite(float(g["med_price"])):
                rec["median_prices"].append(float(g["med_price"]))
            rec["latest_name"] = str(g["name"])
            rec["latest_category"] = str(g["cat"])
            if g["item_id"] is not None:
                rec["item_id"] = int(g["item_id"])

    # Compute pair connectivity per asset from peak Forbidden Rites + live Standard pairs
    hub_conn: dict[str, dict[str, int]] = defaultdict(lambda: {"exalted": 0, "chaos": 0, "divine": 0, "other": 0, "total_pairs": 0})
    for row in all_pair_rows:
        if row["slug"] not in ("forbidden-rites-peak-20260908", "standard"):
            continue
        a1, a2 = row["c1_asset_id"], row["c2_asset_id"]
        for me, peer in ((a1, a2), (a2, a1)):
            c = hub_conn[me]
            c["total_pairs"] += 1
            if peer in ("exalted", "chaos", "divine"):
                c[peer] += 1
            else:
                c["other"] += 1

    # Merge canonical category directory (using Forbidden Rites + Standard union)
    cat_map: dict[str, dict[str, Any]] = {}
    for slug in ("forbidden-rites", "standard", "runes-of-aldur", "fate-of-the-vaal", "rise-of-the-abyssal", "dawn-of-the-hunt"):
        if slug not in snapshots:
            continue
        for c in snapshots[slug]["currency_categories"]:
            if c["api_id"] not in cat_map:
                cat_map[c["api_id"]] = c

    # Merge latest rich item metadata across all snapshots
    merged_meta: dict[str, dict[str, Any]] = {}
    for slug in ("dawn-of-the-hunt", "rise-of-the-abyssal", "fate-of-the-vaal", "runes-of-aldur", "standard", "forbidden-rites"):
        if slug not in snapshots:
            continue
        for aid, m in snapshots[slug]["items_meta"].items():
            merged_meta[aid] = m

    ref_set = {"exalted", "chaos", "divine"}
    unit_gold_map = gold_cfg.get("unit_gold_by_asset_id", {})
    cat_gold_map = gold_cfg.get("unit_gold_by_category_default", {})

    all_asset_ids = sorted(set(hist_agg.keys()) | set(merged_meta.keys()))
    catalog_records: list[dict[str, Any]] = []
    for aid in all_asset_ids:
        h = hist_agg.get(aid)
        m = merged_meta.get(aid, {})
        cat = str(m.get("category") or (h["latest_category"] if h else "unknown"))
        name = str(m.get("asset_name") or (h["latest_name"] if h else aid))
        med_vol = float(sorted(h["median_vols"])[len(h["median_vols"]) // 2]) if (h and h["median_vols"]) else 0.0
        med_px = float(sorted(h["median_prices"])[len(h["median_prices"]) // 2]) if (h and h["median_prices"]) else float(m.get("current_price_ex") or 0.0)
        is_ref = aid in ref_set
        tier = classify_liquidity_tier(med_vol, is_ref)
        conn = hub_conn[aid]
        unit_gold = float(unit_gold_map.get(aid, cat_gold_map.get(cat, 120.0)))

        catalog_records.append(
            {
                "asset_id": aid,
                "asset_name": name,
                "category": cat,
                "category_label": cat_map.get(cat, {}).get("label", cat),
                "item_id": m.get("item_id") or (h["item_id"] if h else None),
                "currency_item_id": m.get("currency_item_id"),
                "base_item_type_id": m.get("base_item_type_id"),
                "icon_url": m.get("icon_url"),
                "is_reference_currency": is_ref,
                "seasons_present": sorted(h["seasons"]) if h else [],
                "season_count": len(h["seasons"]) if h else 0,
                "total_hourly_rows": int(h["total_hourly_rows"]) if h else 0,
                "median_price_ex": round(med_px, 4),
                "median_hourly_vol_ex": round(med_vol, 2),
                "liquidity_tier": tier,
                "unit_gold_fee_prior": unit_gold,
                "has_exalted_pair": conn["exalted"] > 0,
                "has_chaos_pair": conn["chaos"] > 0,
                "has_divine_pair": conn["divine"] > 0,
                "peer_pair_count": conn["total_pairs"],
            }
        )

    # Sort catalog by category then median hourly volume descending
    catalog_records.sort(key=lambda r: (r["category"], -r["median_hourly_vol_ex"], r["asset_id"]))

    # Save catalog Parquet
    df_cat = pl.DataFrame(
        [
            {**r, "seasons_present": ",".join(r["seasons_present"])}
            for r in catalog_records
        ]
    )
    cat_parquet_path = parquet_dir / "currency_exchange_catalog.parquet"
    df_cat.write_parquet(cat_parquet_path, compression="zstd", compression_level=3)

    # Category-level rollup
    cat_summaries: list[dict[str, Any]] = []
    for cat_id in sorted(cat_map.keys()):
        items = [r for r in catalog_records if r["category"] == cat_id]
        tier_counts = defaultdict(int)
        for it in items:
            tier_counts[it["liquidity_tier"]] += 1
        cat_summaries.append(
            {
                "api_id": cat_id,
                "label": cat_map[cat_id]["label"],
                "icon": cat_map[cat_id].get("icon", ""),
                "item_count": len(items),
                "total_hourly_rows": sum(it["total_hourly_rows"] for it in items),
                "with_divine_pair": sum(1 for it in items if it["has_divine_pair"]),
                "with_chaos_pair": sum(1 for it in items if it["has_chaos_pair"]),
                "with_exalted_pair": sum(1 for it in items if it["has_exalted_pair"]),
                "tier_counts": dict(tier_counts),
                "top_items": [
                    {
                        "asset_id": it["asset_id"],
                        "asset_name": it["asset_name"],
                        "median_price_ex": it["median_price_ex"],
                        "median_hourly_vol_ex": it["median_hourly_vol_ex"],
                        "liquidity_tier": it["liquidity_tier"],
                    }
                    for it in items[:5]
                ],
            }
        )

    # Save SSOT config/domain/currency_exchange_catalog.v1.json
    ssot_payload = {
        "schema_version": "1.0.0",
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "source": "poe2scout",
        "realm": "poe2",
        "reference_currencies": ["exalted", "chaos", "divine"],
        "leagues_covered": [s["league"] for s in all_softcore],
        "category_count": len(cat_summaries),
        "total_unique_assets": len(catalog_records),
        "total_hourly_rows_all_leagues": sum(r["total_hourly_rows"] for r in catalog_records),
        "pair_snapshot_rows": len(all_pair_rows),
        "categories": cat_summaries,
        "assets": catalog_records,
    }
    ssot_path = config_dir / "currency_exchange_catalog.v1.json"
    ssot_path.write_text(json.dumps(ssot_payload, indent=2), encoding="utf-8")

    # Update dataset_manifest.json to include Standard + catalog + exchange_pairs_snapshot
    manifest_path = parquet_dir / "dataset_manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {"seasons": []}
    existing_slugs = {s["slug"] for s in manifest.get("seasons", [])}
    if "standard" not in existing_slugs:
        manifest.setdefault("seasons", []).append(std_summary)
    else:
        manifest["seasons"] = [std_summary if s["slug"] == "standard" else s for s in manifest["seasons"]]
    manifest["generated_at_utc"] = datetime.now(timezone.utc).isoformat()
    manifest["total_market_rows"] = sum(s["market_rows"] for s in manifest["seasons"])
    manifest["extra_tables"] = {
        "currency_exchange_catalog": {
            "relative_path": "currency_exchange_catalog.parquet",
            "rows": df_cat.height,
            "bytes": cat_parquet_path.stat().st_size,
            "sha256": sha256_file(cat_parquet_path),
        },
        "exchange_pairs_snapshot": {
            "relative_path": "exchange_pairs_snapshot.parquet",
            "rows": df_pairs.height,
            "bytes": pairs_parquet_path.stat().st_size,
            "sha256": sha256_file(pairs_parquet_path),
        },
    }
    manifest["total_bytes"] = (
        sum(f["bytes"] for s in manifest["seasons"] for f in s["files"].values())
        + cat_parquet_path.stat().st_size
        + pairs_parquet_path.stat().st_size
    )
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    # Render human-readable catalog report
    docs_dir.mkdir(parents=True, exist_ok=True)
    md_path = docs_dir / "poe2scout_currency_exchange_catalog.md"
    md_path.write_text(render_catalog_markdown(ssot_payload, snapshots, peak_rows), encoding="utf-8")

    print(
        f"\n[CATALOG COMPLETE]\n"
        f"  - Categories: {len(cat_summaries)} | Unique Exchange Assets: {len(catalog_records)}\n"
        f"  - Total 1H Rows (5 Seasons + Standard): {ssot_payload['total_hourly_rows_all_leagues']:,}\n"
        f"  - Bilateral Snapshot Pairs Stored: {len(all_pair_rows):,}\n"
        f"  - SSOT JSON: {ssot_path}\n"
        f"  - Report MD: {md_path}\n"
        f"  - Parquets : {cat_parquet_path}, {pairs_parquet_path}"
    )


def render_catalog_markdown(
    payload: dict[str, Any],
    snapshots: dict[str, dict[str, Any]],
    peak_rows: list[dict[str, Any]],
) -> str:
    lines = [
        "# PoE2Scout Currency Exchange 全目录收录与数据盘点",
        "",
        f"- Generated UTC: `{payload['generated_at_utc']}`",
        f"- 覆盖范围：poe2scout 通货互换全部 **{payload['category_count']} 大目录**、**{payload['total_unique_assets']} 种唯一可互换通货/物品**",
        f"- 覆盖赛季（1H 小时级价量）：5 个完整历史软核赛季 + `Standard`（合计 **{payload['total_hourly_rows_all_leagues']:,}** 小时行）",
        f"- 双边互换对快照（`exchange_pairs_snapshot.parquet`）：合计 **{payload['pair_snapshot_rows']:,}** 条无向双边对（含 `Forbidden Rites` 旺季 **{len(peak_rows):,}** 对 + 6 服实时最新双边对，含 `ValueTraded`/`VolumeTraded`/`HighestStock`/`StockValue`）",
        "- 上游 API 边界核实：`poe2scout` 源码中虽存在 `/Currencies/Pairs/{id1}/{id2}/History` 路由，但线上实测所有 12 个服均返回空数组 `[]`；因此历史多赛季全目录 1H 价量来自 `Items/{itemId}/History`，真实双边盘口互换历史依赖本地 Docker 每小时持续沉淀（`npm run collector:local:up`）或官方 GGG `service:cxapi`。",
        "",
        "## 1. 17 大通货互换目录总览",
        "",
        "| 目录 ID (`api_id`) | 官网目录名 (`Label`) | 收录物品数 | 6服累计 1H 行数 | 连通 Divine 对 | 连通 Chaos 对 | 连通 Exalted 对 | 流动性分层 (`S/A/B/C/D`) | 代表性核心高流动性通货 (Top 3) |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | --- | --- |",
    ]
    for c in sorted(payload["categories"], key=lambda x: -x["total_hourly_rows"]):
        tc = c["tier_counts"]
        tier_str = f"{tc.get('S_hub',0)}/{tc.get('A_high',0)}/{tc.get('B_medium',0)}/{tc.get('C_low',0)}/{tc.get('D_thin',0)}"
        tops = ", ".join(f"{t['asset_name']} ({t['median_price_ex']:.1f}Ex)" for t in c["top_items"][:3])
        lines.append(
            f"| `{c['api_id']}` | {c['label']} | {c['item_count']} | {c['total_hourly_rows']:,} | "
            f"{c['with_divine_pair']} | {c['with_chaos_pair']} | {c['with_exalted_pair']} | `{tier_str}` | {tops} |"
        )

    lines += [
        "",
        "## 2. 全市场高流动性主力池（S_hub + A_high，中位小时成交额 >= 5,000 Ex）",
        "",
        "| 资产名 | `asset_id` | 目录 | 分层 | 覆盖赛季数 | 累计 1H 行 | 中位价 (Ex) | 中位小时量 (Ex) | 直连枢纽 (Ex/Ch/Div) | 单件金币先验 |",
        "| --- | --- | --- | --- | ---: | ---: | ---: | ---: | --- | ---: |",
    ]
    high_liq = [
        a for a in payload["assets"] if a["liquidity_tier"] in ("S_hub", "A_high")
    ]
    high_liq.sort(key=lambda a: -a["median_hourly_vol_ex"])
    for a in high_liq[:60]:
        hubs = f"{'Y' if a['has_exalted_pair'] else '-'}/{'Y' if a['has_chaos_pair'] else '-'}/{'Y' if a['has_divine_pair'] else '-'}"
        lines.append(
            f"| {a['asset_name']} | `{a['asset_id']}` | `{a['category']}` | `{a['liquidity_tier']}` | "
            f"{a['season_count']} | {a['total_hourly_rows']:,} | {a['median_price_ex']:.2f} | "
            f"{a['median_hourly_vol_ex']:,.0f} | `{hubs}` | {int(a['unit_gold_fee_prior'])} |"
        )

    lines += [
        "",
        "## 3. 各服双边互换对快照收集情况",
        "",
        "| 赛季 / 来源 | 双边交易对数 | 备注 |",
        "| --- | ---: | --- |",
        f"| `Forbidden Rites` (2026-09-08 赛季旺季缓存) | {len(peak_rows):,} | 612 节点完整星型网（Ex=577, Chaos=443, Div=320） |",
    ]
    for slug, snap in snapshots.items():
        lines.append(f"| `{snap['league']}` (最新实时双边 API) | {len(snap['pair_rows']):,} | 含双边 `ValueTraded`/`VolumeTraded`/`HighestStock` |")

    lines.append("")
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description="Collect full poe2scout 17-category Currency Exchange catalog.")
    parser.add_argument("--parquet-dir", default="research/data/parquet")
    parser.add_argument("--config-dir", default="config/domain")
    parser.add_argument("--docs-dir", default="docs/research")
    parser.add_argument("--concurrency", type=int, default=8)
    parser.add_argument("--force-standard", action="store_true")
    args = parser.parse_args()
    asyncio.run(main_async(args))


if __name__ == "__main__":
    main()
