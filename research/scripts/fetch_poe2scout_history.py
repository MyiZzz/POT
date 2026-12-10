#!/usr/bin/env python3
"""Fetch multi-season 1H PoE2 economy history from poe2scout into partitioned Parquet files.

Outputs under <out-dir>/league=<slug>/:
  - market_hourly.parquet
  - macro_hourly.parquet
  - assets_dim.parquet
Plus <out-dir>/dataset_manifest.json with integrity metrics.
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import math
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import quote

import httpx
import polars as pl

BASE_URL = "https://api.poe2scout.com"
USER_AGENT = "POT-Research/0.1 (contact:https://github.com/MyiZzz/POT)"
FALLBACK_CURRENCY_CATEGORIES = [
    "abyss",
    "breach",
    "currency",
    "delirium",
    "essences",
    "expedition",
    "fragments",
    "idol",
    "incursion",
    "lineagesupportgems",
    "ritual",
    "runes",
    "ultimatum",
    "uncutgems",
    "vaal",
    "vaultkeys",
    "verisium",
]


def parse_iso_utc(raw: str) -> datetime | None:
    if not raw or not isinstance(raw, str):
        return None
    s = raw.strip()
    if s.endswith("Z"):
        s = s[:-1] + "+00:00"
    # Truncate >6 fractional digits (e.g. .NET 7-digit ticks) for Python compatibility
    if "." in s:
        head, tail = s.split(".", 1)
        tz_idx = max(tail.find("+"), tail.find("-"))
        if tz_idx != -1:
            frac = tail[:tz_idx][:6]
            tz = tail[tz_idx:]
            s = f"{head}.{frac}{tz}"
        else:
            s = f"{head}.{tail[:6]}"
    try:
        dt = datetime.fromisoformat(s)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except ValueError:
        return None


def floor_to_hour(dt: datetime) -> datetime:
    return dt.replace(minute=0, second=0, microsecond=0)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


async def fetch_json_retry(
    client: httpx.AsyncClient,
    url: str,
    semaphore: asyncio.Semaphore,
    max_retries: int = 5,
) -> Any | None:
    backoff = 0.8
    for attempt in range(max_retries):
        async with semaphore:
            try:
                resp = await client.get(url)
            except (httpx.TimeoutException, httpx.TransportError):
                resp = None
        if resp is not None:
            if resp.status_code == 200:
                try:
                    return resp.json()
                except ValueError:
                    return None
            if resp.status_code in (400, 404):
                return None
            if resp.status_code == 429:
                retry_after = resp.headers.get("Retry-After")
                wait_s = float(retry_after) if retry_after and retry_after.isdigit() else backoff * 2
                await asyncio.sleep(min(wait_s, 15.0))
                backoff = min(backoff * 2, 12.0)
                continue
        await asyncio.sleep(backoff)
        backoff = min(backoff * 2, 12.0)
    return None


async def discover_categories(
    client: httpx.AsyncClient,
    league: str,
    semaphore: asyncio.Semaphore,
) -> list[str]:
    url = f"{BASE_URL}/poe2/Leagues/{quote(league)}/Items/Categories"
    data = await fetch_json_retry(client, url, semaphore)
    if isinstance(data, dict):
        cats = [
            c.get("ApiId").strip()
            for c in (data.get("CurrencyCategories") or [])
            if isinstance(c, dict) and isinstance(c.get("ApiId"), str) and c.get("ApiId").strip()
        ]
        if cats:
            return sorted(set(cats))
    return list(FALLBACK_CURRENCY_CATEGORIES)


async def fetch_league_items(
    client: httpx.AsyncClient,
    league: str,
    categories: list[str],
    semaphore: asyncio.Semaphore,
) -> list[dict[str, Any]]:
    items_by_id: dict[int, dict[str, Any]] = {}
    for cat in categories:
        page = 1
        pages = 1
        while page <= pages:
            url = (
                f"{BASE_URL}/poe2/Leagues/{quote(league)}/Currencies/ByCategory"
                f"?Category={quote(cat)}&Page={page}&PerPage=250"
            )
            data = await fetch_json_retry(client, url, semaphore)
            if not isinstance(data, dict):
                break
            pages = max(1, min(25, int(data.get("Pages") or 1)))
            for raw in data.get("Items") or []:
                if not isinstance(raw, dict):
                    continue
                item_id = raw.get("ItemId")
                api_id = raw.get("ApiId")
                text = raw.get("Text")
                if not isinstance(item_id, int) or not isinstance(api_id, str) or not isinstance(text, str):
                    continue
                price = raw.get("CurrentPrice")
                qty = raw.get("CurrentQuantity")
                items_by_id[item_id] = {
                    "item_id": item_id,
                    "asset_id": api_id.strip(),
                    "asset_name": text.strip(),
                    "category": (raw.get("CategoryApiId") or cat).strip(),
                    "current_price_ex": float(price) if isinstance(price, (int, float)) and math.isfinite(price) else None,
                    "current_quantity": float(qty) if isinstance(qty, (int, float)) and math.isfinite(qty) else None,
                }
            page += 1
    return sorted(items_by_id.values(), key=lambda x: x["item_id"])


async def fetch_item_full_history(
    client: httpx.AsyncClient,
    league: str,
    item: dict[str, Any],
    semaphore: asyncio.Semaphore,
    log_count: int = 2000,
    max_pages: int = 6,
) -> list[tuple[datetime, str, float, float | None]]:
    """Return deduplicated hourly (snapshot_hour, raw_time, price_ex, quantity) points."""
    by_hour: dict[datetime, tuple[datetime, str, float, float | None]] = {}
    end_time: str | None = None
    seen_end_times: set[str] = set()

    for _ in range(max_pages):
        url = f"{BASE_URL}/poe2/Leagues/{quote(league)}/Items/{item['item_id']}/History?LogCount={log_count}"
        if end_time is not None:
            url += f"&EndTime={quote(end_time)}"
        data = await fetch_json_retry(client, url, semaphore)
        if not isinstance(data, dict):
            break
        logs = data.get("PriceHistory") or []
        if not isinstance(logs, list) or not logs:
            break

        oldest_dt: datetime | None = None
        for pt in logs:
            if not isinstance(pt, dict):
                continue
            raw_time = pt.get("Time")
            price = pt.get("Price")
            if not isinstance(raw_time, str) or not isinstance(price, (int, float)):
                continue
            price_f = float(price)
            if not math.isfinite(price_f) or price_f <= 0:
                continue
            dt = parse_iso_utc(raw_time)
            if dt is None:
                continue
            if oldest_dt is None or dt < oldest_dt:
                oldest_dt = dt
            hour = floor_to_hour(dt)
            qty_raw = pt.get("Quantity")
            qty_f: float | None = None
            if isinstance(qty_raw, (int, float)) and math.isfinite(qty_raw) and qty_raw >= 0:
                qty_f = float(qty_raw)
            prev = by_hour.get(hour)
            if prev is None or dt >= prev[0]:
                by_hour[hour] = (dt, raw_time, price_f, qty_f)

        has_more = bool(data.get("HasMore"))
        if not has_more or oldest_dt is None or len(logs) < 2:
            break
        # Step back 1 second before the oldest point for exact pagination
        next_end = datetime.fromtimestamp(oldest_dt.timestamp() - 1, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        if next_end in seen_end_times:
            break
        seen_end_times.add(next_end)
        end_time = next_end

    return [(hour, rec[1], rec[2], rec[3]) for hour, rec in sorted(by_hour.items())]


async def fetch_macro_history(
    client: httpx.AsyncClient,
    league: str,
    semaphore: asyncio.Semaphore,
    limit: int = 5000,
) -> list[dict[str, Any]]:
    url = f"{BASE_URL}/poe2/Leagues/{quote(league)}/SnapshotHistory?Limit={limit}"
    data = await fetch_json_retry(client, url, semaphore)
    rows: list[dict[str, Any]] = []
    if not isinstance(data, dict):
        return rows
    by_epoch: dict[int, dict[str, Any]] = {}
    for pt in data.get("Data") or []:
        if not isinstance(pt, dict):
            continue
        epoch = pt.get("Epoch")
        if not isinstance(epoch, int):
            continue
        dt = floor_to_hour(datetime.fromtimestamp(epoch, tz=timezone.utc))
        mcap = pt.get("MarketCap")
        vol = pt.get("Volume")
        by_epoch[epoch] = {
            "snapshot_hour": dt,
            "epoch": epoch,
            "market_cap": float(mcap) if isinstance(mcap, (int, float)) and math.isfinite(mcap) else None,
            "volume": float(vol) if isinstance(vol, (int, float)) and math.isfinite(vol) else None,
        }
    return [by_epoch[k] for k in sorted(by_epoch)]


async def fetch_season(
    client: httpx.AsyncClient,
    season: dict[str, Any],
    out_dir: Path,
    concurrency: int,
    force: bool,
) -> dict[str, Any]:
    slug = season["slug"]
    league = season["league"]
    league_dir = out_dir / f"league={slug}"
    market_path = league_dir / "market_hourly.parquet"
    macro_path = league_dir / "macro_hourly.parquet"
    assets_path = league_dir / "assets_dim.parquet"

    if not force and market_path.exists() and macro_path.exists() and assets_path.exists():
        df_m = pl.read_parquet(market_path)
        df_a = pl.read_parquet(assets_path)
        df_mac = pl.read_parquet(macro_path)
        print(f"[SKIP] {league} already exists ({df_m.height:,} hourly rows, {df_a.height} assets)")
        return build_league_summary(season, df_m, df_mac, df_a, market_path, macro_path, assets_path)

    t0 = time.monotonic()
    semaphore = asyncio.Semaphore(concurrency)
    print(f"[START] Fetching {league} ({slug})...")
    categories = await discover_categories(client, league, semaphore)
    items = await fetch_league_items(client, league, categories, semaphore)
    macro_rows = await fetch_macro_history(client, league, semaphore)
    print(f"  -> {league}: {len(categories)} categories, {len(items)} items, {len(macro_rows)} macro hours")

    # Fetch all item histories concurrently with bounded semaphore
    completed = 0
    total = len(items)

    async def worker(item: dict[str, Any]) -> tuple[dict[str, Any], list[tuple[datetime, str, float, float | None]]]:
        nonlocal completed
        pts = await fetch_item_full_history(client, league, item, semaphore)
        completed += 1
        if completed % 100 == 0 or completed == total:
            print(f"  -> {league}: {completed}/{total} items ({time.monotonic() - t0:.1f}s)")
        return item, pts

    results = await asyncio.gather(*(worker(it) for it in items))

    market_records: list[dict[str, Any]] = []
    asset_records: list[dict[str, Any]] = []
    for item, pts in results:
        min_h = pts[0][0] if pts else None
        max_h = pts[-1][0] if pts else None
        asset_records.append(
            {
                "league": league,
                "slug": slug,
                "item_id": item["item_id"],
                "asset_id": item["asset_id"],
                "asset_name": item["asset_name"],
                "category": item["category"],
                "current_price_ex": item["current_price_ex"],
                "current_quantity": item["current_quantity"],
                "history_points": len(pts),
                "min_hour": min_h,
                "max_hour": max_h,
            }
        )
        for hour, raw_time, price_ex, qty in pts:
            market_records.append(
                {
                    "league": league,
                    "slug": slug,
                    "snapshot_hour": hour,
                    "raw_time": raw_time,
                    "item_id": item["item_id"],
                    "asset_id": item["asset_id"],
                    "asset_name": item["asset_name"],
                    "category": item["category"],
                    "price_ex": price_ex,
                    "quantity": qty,
                    "volume_ex_proxy": (price_ex * qty) if qty is not None else None,
                }
            )

    league_dir.mkdir(parents=True, exist_ok=True)
    df_market = pl.DataFrame(
        market_records,
        schema={
            "league": pl.Utf8,
            "slug": pl.Utf8,
            "snapshot_hour": pl.Datetime("us", "UTC"),
            "raw_time": pl.Utf8,
            "item_id": pl.Int64,
            "asset_id": pl.Utf8,
            "asset_name": pl.Utf8,
            "category": pl.Utf8,
            "price_ex": pl.Float64,
            "quantity": pl.Float64,
            "volume_ex_proxy": pl.Float64,
        },
    ).sort(["snapshot_hour", "asset_id"])

    df_macro = pl.DataFrame(
        [{"league": league, "slug": slug, **r} for r in macro_rows],
        schema={
            "league": pl.Utf8,
            "slug": pl.Utf8,
            "snapshot_hour": pl.Datetime("us", "UTC"),
            "epoch": pl.Int64,
            "market_cap": pl.Float64,
            "volume": pl.Float64,
        },
    ).sort("snapshot_hour")

    df_assets = pl.DataFrame(
        asset_records,
        schema={
            "league": pl.Utf8,
            "slug": pl.Utf8,
            "item_id": pl.Int64,
            "asset_id": pl.Utf8,
            "asset_name": pl.Utf8,
            "category": pl.Utf8,
            "current_price_ex": pl.Float64,
            "current_quantity": pl.Float64,
            "history_points": pl.Int64,
            "min_hour": pl.Datetime("us", "UTC"),
            "max_hour": pl.Datetime("us", "UTC"),
        },
    ).sort(["category", "asset_id"])

    df_market.write_parquet(market_path, compression="zstd", compression_level=3)
    df_macro.write_parquet(macro_path, compression="zstd", compression_level=3)
    df_assets.write_parquet(assets_path, compression="zstd", compression_level=3)

    elapsed = time.monotonic() - t0
    print(
        f"[DONE] {league}: {df_market.height:,} hourly rows, "
        f"{df_market['snapshot_hour'].n_unique():,} distinct hours, "
        f"{market_path.stat().st_size / (1024 * 1024):.2f} MB ({elapsed:.1f}s)"
    )
    return build_league_summary(season, df_market, df_macro, df_assets, market_path, macro_path, assets_path)


def build_league_summary(
    season: dict[str, Any],
    df_market: pl.DataFrame,
    df_macro: pl.DataFrame,
    df_assets: pl.DataFrame,
    market_path: Path,
    macro_path: Path,
    assets_path: Path,
) -> dict[str, Any]:
    min_h = df_market["snapshot_hour"].min() if df_market.height > 0 else None
    max_h = df_market["snapshot_hour"].max() if df_market.height > 0 else None
    n_hours = int(df_market["snapshot_hour"].n_unique()) if df_market.height > 0 else 0
    span_hours = int((max_h - min_h).total_seconds() // 3600) + 1 if min_h and max_h else 0
    coverage = round(n_hours / span_hours, 4) if span_hours > 0 else 0.0
    qty_non_null = round(1.0 - (df_market["quantity"].null_count() / max(1, df_market.height)), 4)

    return {
        "slug": season["slug"],
        "league": season["league"],
        "order": season["order"],
        "market_rows": df_market.height,
        "macro_rows": df_macro.height,
        "assets_total": df_assets.height,
        "assets_with_history": int(df_assets.filter(pl.col("history_points") > 0).height),
        "distinct_hours": n_hours,
        "span_hours": span_hours,
        "hourly_coverage_ratio": coverage,
        "quantity_non_null_ratio": qty_non_null,
        "min_hour_utc": min_h.isoformat() if min_h else None,
        "max_hour_utc": max_h.isoformat() if max_h else None,
        "files": {
            "market_hourly": {
                "relative_path": f"league={season['slug']}/market_hourly.parquet",
                "bytes": market_path.stat().st_size,
                "sha256": sha256_file(market_path),
            },
            "macro_hourly": {
                "relative_path": f"league={season['slug']}/macro_hourly.parquet",
                "bytes": macro_path.stat().st_size,
                "sha256": sha256_file(macro_path),
            },
            "assets_dim": {
                "relative_path": f"league={season['slug']}/assets_dim.parquet",
                "bytes": assets_path.stat().st_size,
                "sha256": sha256_file(assets_path),
            },
        },
    }


async def run_all(args: argparse.Namespace) -> None:
    seasons_cfg = json.loads(Path(args.seasons_config).read_text(encoding="utf-8"))
    seasons = seasons_cfg["seasons"]
    if args.only:
        wanted = set(args.only.split(","))
        seasons = [s for s in seasons if s["slug"] in wanted or s["league"] in wanted]

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    limits = httpx.Limits(max_connections=args.concurrency * 2, max_keepalive_connections=args.concurrency)
    timeout = httpx.Timeout(20.0, connect=10.0)
    summaries: list[dict[str, Any]] = []

    async with httpx.AsyncClient(
        headers={"User-Agent": USER_AGENT},
        limits=limits,
        timeout=timeout,
        follow_redirects=True,
    ) as client:
        for season in seasons:
            summary = await fetch_season(client, season, out_dir, args.concurrency, args.force)
            summaries.append(summary)

    manifest = {
        "schema_version": "1.0.0",
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "source": "poe2scout",
        "realm": "poe2",
        "total_market_rows": sum(s["market_rows"] for s in summaries),
        "total_bytes": sum(
            f["bytes"] for s in summaries for f in s["files"].values()
        ),
        "seasons": summaries,
    }
    manifest_path = out_dir / "dataset_manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(
        f"\n[COMPLETE] Manifest written to {manifest_path}\n"
        f"Total rows: {manifest['total_market_rows']:,} | "
        f"Total size: {manifest['total_bytes'] / (1024 * 1024):.2f} MB"
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch poe2scout multi-season 1H history to Parquet.")
    parser.add_argument("--seasons-config", default="config/domain/seasons.json")
    parser.add_argument("--out-dir", default="research/data/parquet")
    parser.add_argument("--concurrency", type=int, default=8)
    parser.add_argument("--only", default="", help="Comma-separated season slugs to fetch")
    parser.add_argument("--force", action="store_true", help="Re-fetch even if Parquet already exists")
    args = parser.parse_args()
    asyncio.run(run_all(args))


if __name__ == "__main__":
    main()
