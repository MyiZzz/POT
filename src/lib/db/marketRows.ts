import { createHash } from "node:crypto";
import type { ExchangeRateEdge, MarketSnapshot, MarketState, RawSample, Realm, SourceHealth } from "@/lib/types";

export type AssetRow = {
  canonicalAssetId: string;
  sourceId: string;
  sourceAssetId: string;
  displayName: string;
  normalizedName: string;
  category: string;
  firstSeenAt: string;
  lastSeenAt: string;
};

export type MarketSnapshotRow = {
  sourceId: string;
  league: string;
  realm: Realm;
  assetId: string;
  canonicalAssetId: string;
  snapshotHour: string;
  capturedAt: string;
  priceEx: number | null;
  priceDiv: number | null;
  priceChaos: number | null;
  volume: number | null;
  stock: number | null;
  demand: number | null;
  confidence: number;
  rawJson: Record<string, unknown>;
};

export type ExchangePairRow = {
  sourceId: string;
  league: string;
  realm: Realm;
  fromAssetId: string;
  toAssetId: string;
  fromCanonicalAssetId: string;
  toCanonicalAssetId: string;
  snapshotHour: string;
  capturedAt: string;
  rate: number;
  reverseRate: number | null;
  volume: number | null;
  stock: number | null;
  goldCost: number | null;
  confidence: number;
  rawJson: Record<string, unknown>;
};

export type RawSampleRow = RawSample & {
  sampleHash: string;
};

export type SourceHealthRow = SourceHealth & {
  rawJson: Record<string, unknown>;
};

function cleanPart(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export function normalizeAssetName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

export function canonicalAssetId(sourceId: string, assetId: string): string {
  return `${cleanPart(sourceId)}:${cleanPart(assetId)}`;
}

export function snapshotHour(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    throw new Error(`Invalid snapshot timestamp: ${value}`);
  }
  date.setUTCMinutes(0, 0, 0);
  return date.toISOString();
}

function rawJsonFromSnapshot(snapshot: MarketSnapshot): Record<string, unknown> {
  return {
    sourcePriceFields: snapshot.sourcePriceFields,
    rawExcerpt: snapshot.rawExcerpt,
    history: snapshot.history,
  };
}

function rawJsonFromEdge(edge: ExchangeRateEdge): Record<string, unknown> {
  return {
    fromPriceEx: edge.fromPriceEx,
    toPriceEx: edge.toPriceEx,
  };
}

function upsertAsset(map: Map<string, AssetRow>, asset: AssetRow): void {
  const existing = map.get(asset.canonicalAssetId);
  if (!existing) {
    map.set(asset.canonicalAssetId, asset);
    return;
  }
  map.set(asset.canonicalAssetId, {
    ...existing,
    firstSeenAt: existing.firstSeenAt < asset.firstSeenAt ? existing.firstSeenAt : asset.firstSeenAt,
    lastSeenAt: existing.lastSeenAt > asset.lastSeenAt ? existing.lastSeenAt : asset.lastSeenAt,
  });
}

export function assetRowsFromMarketState(state: MarketState): AssetRow[] {
  const rows = new Map<string, AssetRow>();

  for (const snapshot of state.snapshots) {
    upsertAsset(rows, {
      canonicalAssetId: canonicalAssetId(snapshot.sourceId, snapshot.assetId),
      sourceId: snapshot.sourceId,
      sourceAssetId: snapshot.assetId,
      displayName: snapshot.assetName,
      normalizedName: normalizeAssetName(snapshot.assetName),
      category: snapshot.category,
      firstSeenAt: snapshot.capturedAt,
      lastSeenAt: snapshot.capturedAt,
    });
  }

  for (const edge of state.exchangeEdges) {
    upsertAsset(rows, {
      canonicalAssetId: canonicalAssetId(edge.sourceId, edge.fromAssetId),
      sourceId: edge.sourceId,
      sourceAssetId: edge.fromAssetId,
      displayName: edge.fromAssetName,
      normalizedName: normalizeAssetName(edge.fromAssetName),
      category: "exchange",
      firstSeenAt: edge.capturedAt,
      lastSeenAt: edge.capturedAt,
    });
    upsertAsset(rows, {
      canonicalAssetId: canonicalAssetId(edge.sourceId, edge.toAssetId),
      sourceId: edge.sourceId,
      sourceAssetId: edge.toAssetId,
      displayName: edge.toAssetName,
      normalizedName: normalizeAssetName(edge.toAssetName),
      category: "exchange",
      firstSeenAt: edge.capturedAt,
      lastSeenAt: edge.capturedAt,
    });
  }

  return [...rows.values()].sort((a, b) => a.canonicalAssetId.localeCompare(b.canonicalAssetId));
}

export function marketSnapshotRowsFromState(state: MarketState): MarketSnapshotRow[] {
  return state.snapshots.map((snapshot) => ({
    sourceId: snapshot.sourceId,
    league: snapshot.league,
    realm: snapshot.realm,
    assetId: snapshot.assetId,
    canonicalAssetId: canonicalAssetId(snapshot.sourceId, snapshot.assetId),
    snapshotHour: snapshotHour(snapshot.capturedAt),
    capturedAt: snapshot.capturedAt,
    priceEx: snapshot.priceEx,
    priceDiv: snapshot.priceDiv ?? null,
    priceChaos: snapshot.priceChaos ?? null,
    volume: snapshot.volume1h ?? snapshot.volume24h ?? null,
    stock: snapshot.supply ?? null,
    demand: snapshot.demand ?? null,
    confidence: snapshot.confidence,
    rawJson: rawJsonFromSnapshot(snapshot),
  }));
}

export function exchangePairRowsFromState(state: MarketState): ExchangePairRow[] {
  return state.exchangeEdges.map((edge) => ({
    sourceId: edge.sourceId,
    league: edge.league,
    realm: edge.realm,
    fromAssetId: edge.fromAssetId,
    toAssetId: edge.toAssetId,
    fromCanonicalAssetId: canonicalAssetId(edge.sourceId, edge.fromAssetId),
    toCanonicalAssetId: canonicalAssetId(edge.sourceId, edge.toAssetId),
    snapshotHour: snapshotHour(edge.capturedAt),
    capturedAt: edge.capturedAt,
    rate: edge.rate,
    reverseRate: edge.rate > 0 ? 1 / edge.rate : null,
    volume: edge.volumeEx ?? null,
    stock: edge.stock ?? null,
    goldCost: edge.goldCost ?? null,
    confidence: edge.confidence,
    rawJson: rawJsonFromEdge(edge),
  }));
}

export function rawSampleHash(sample: RawSample): string {
  return createHash("sha256")
    .update([sample.sourceId, sample.capturedAt, sample.endpoint, sample.statusCode ?? "", sample.excerpt].join("\0"))
    .digest("hex");
}

export function rawSampleRowsFromState(state: MarketState): RawSampleRow[] {
  return state.rawSamples.map((sample) => ({
    ...sample,
    sampleHash: rawSampleHash(sample),
  }));
}

export function sourceHealthRowsFromState(state: MarketState): SourceHealthRow[] {
  return state.sourceHealth.map((health) => ({
    ...health,
    rawJson: {
      sourceId: health.sourceId,
      status: health.status,
      endpoint: health.endpoint,
      errorMessage: health.errorMessage,
    },
  }));
}
