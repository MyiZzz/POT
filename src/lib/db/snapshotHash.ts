import { createHash } from "node:crypto";
import type { ExchangePairRow, MarketSnapshotRow } from "@/lib/db/marketRows";

type HashRecord = Record<string, string | null>;

export type DatabaseMarketSnapshotHashRow = {
  source_id: string;
  league: string;
  realm: string;
  asset_id: string;
  canonical_asset_id: string;
  snapshot_hour: Date | string;
  captured_at: Date | string;
  price_ex: number | string | null;
  price_div: number | string | null;
  price_chaos: number | string | null;
  volume: number | string | null;
  stock: number | string | null;
  demand: number | string | null;
  confidence: number | string;
};

export type DatabaseExchangePairHashRow = {
  source_id: string;
  league: string;
  realm: string;
  from_asset_id: string;
  to_asset_id: string;
  from_canonical_asset_id: string;
  to_canonical_asset_id: string;
  snapshot_hour: Date | string;
  captured_at: Date | string;
  rate: number | string;
  reverse_rate: number | string | null;
  volume: number | string | null;
  stock: number | string | null;
  gold_cost: number | string | null;
  confidence: number | string;
};

function canonicalIso(value: Date | string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : String(value);
}

function canonicalNumber(value: number | string | null | undefined): string | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number.toString() : String(value);
}

function contentHash(rows: HashRecord[]): string | null {
  if (rows.length === 0) {
    return null;
  }
  const sorted = [...rows].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  return createHash("sha256").update(JSON.stringify(sorted)).digest("hex");
}

function localMarketHashRecord(row: MarketSnapshotRow): HashRecord {
  return {
    kind: "market",
    sourceId: row.sourceId,
    league: row.league,
    realm: row.realm,
    assetId: row.assetId,
    canonicalAssetId: row.canonicalAssetId,
    snapshotHour: row.snapshotHour,
    capturedAt: canonicalIso(row.capturedAt),
    priceEx: canonicalNumber(row.priceEx),
    priceDiv: canonicalNumber(row.priceDiv),
    priceChaos: canonicalNumber(row.priceChaos),
    volume: canonicalNumber(row.volume),
    stock: canonicalNumber(row.stock),
    demand: canonicalNumber(row.demand),
    confidence: canonicalNumber(row.confidence),
  };
}

function localExchangeHashRecord(row: ExchangePairRow): HashRecord {
  return {
    kind: "exchange",
    sourceId: row.sourceId,
    league: row.league,
    realm: row.realm,
    fromAssetId: row.fromAssetId,
    toAssetId: row.toAssetId,
    fromCanonicalAssetId: row.fromCanonicalAssetId,
    toCanonicalAssetId: row.toCanonicalAssetId,
    snapshotHour: row.snapshotHour,
    capturedAt: canonicalIso(row.capturedAt),
    rate: canonicalNumber(row.rate),
    reverseRate: canonicalNumber(row.reverseRate),
    volume: canonicalNumber(row.volume),
    stock: canonicalNumber(row.stock),
    goldCost: canonicalNumber(row.goldCost),
    confidence: canonicalNumber(row.confidence),
  };
}

function databaseMarketHashRecord(row: DatabaseMarketSnapshotHashRow): HashRecord {
  return {
    kind: "market",
    sourceId: row.source_id,
    league: row.league,
    realm: row.realm,
    assetId: row.asset_id,
    canonicalAssetId: row.canonical_asset_id,
    snapshotHour: canonicalIso(row.snapshot_hour),
    capturedAt: canonicalIso(row.captured_at),
    priceEx: canonicalNumber(row.price_ex),
    priceDiv: canonicalNumber(row.price_div),
    priceChaos: canonicalNumber(row.price_chaos),
    volume: canonicalNumber(row.volume),
    stock: canonicalNumber(row.stock),
    demand: canonicalNumber(row.demand),
    confidence: canonicalNumber(row.confidence),
  };
}

function databaseExchangeHashRecord(row: DatabaseExchangePairHashRow): HashRecord {
  return {
    kind: "exchange",
    sourceId: row.source_id,
    league: row.league,
    realm: row.realm,
    fromAssetId: row.from_asset_id,
    toAssetId: row.to_asset_id,
    fromCanonicalAssetId: row.from_canonical_asset_id,
    toCanonicalAssetId: row.to_canonical_asset_id,
    snapshotHour: canonicalIso(row.snapshot_hour),
    capturedAt: canonicalIso(row.captured_at),
    rate: canonicalNumber(row.rate),
    reverseRate: canonicalNumber(row.reverse_rate),
    volume: canonicalNumber(row.volume),
    stock: canonicalNumber(row.stock),
    goldCost: canonicalNumber(row.gold_cost),
    confidence: canonicalNumber(row.confidence),
  };
}

export function latestSnapshotHashFromRows(
  marketRows: MarketSnapshotRow[],
  exchangeRows: ExchangePairRow[],
  snapshotHour: string | null,
): string | null {
  if (!snapshotHour) {
    return null;
  }
  return contentHash([
    ...marketRows.filter((row) => row.snapshotHour === snapshotHour).map(localMarketHashRecord),
    ...exchangeRows.filter((row) => row.snapshotHour === snapshotHour).map(localExchangeHashRecord),
  ]);
}

export function databaseSnapshotHashFromRows(
  marketRows: DatabaseMarketSnapshotHashRow[],
  exchangeRows: DatabaseExchangePairHashRow[],
): string | null {
  return contentHash([
    ...marketRows.map(databaseMarketHashRecord),
    ...exchangeRows.map(databaseExchangeHashRecord),
  ]);
}
