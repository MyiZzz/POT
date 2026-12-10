import { createHash } from "node:crypto";
import type { ExchangeRateEdge, MarketSnapshot, MarketState, PricePoint, RawSample, Realm, SourceHealth } from "@/lib/types";

export type AssetRow = {
  canonicalAssetId: string;
  sourceId: string;
  sourceAssetId: string;
  displayName: string;
  normalizedName: string;
  category: string;
  subcategory: string | null;
  iconUrl: string | null;
  metadata: Record<string, unknown>;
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

export type ItemHistoryHourlyRow = {
  sourceId: string;
  league: string;
  realm: Realm;
  assetId: string;
  canonicalAssetId: string;
  snapshotHour: string;
  priceEx: number;
  quantity: number | null;
  rawJson: Record<string, unknown>;
};

export type DailyMarketStatRow = {
  sourceId: string;
  league: string;
  realm: Realm;
  assetId: string;
  canonicalAssetId: string;
  marketDate: string;
  openEx: number;
  highEx: number;
  lowEx: number;
  closeEx: number;
  volume: number | null;
  rawJson: Record<string, unknown>;
};

export type SourceHealthRow = SourceHealth & {
  rawJson: Record<string, unknown>;
};

const TIMEZONE_SUFFIX = /(?:z|[+-]\d{2}:?\d{2})$/i;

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

function pointTimeIso(value: string): string | null {
  const normalized = TIMEZONE_SUFFIX.test(value) ? value : `${value}Z`;
  const date = new Date(normalized);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function pointNumber(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const parsed = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

function rawJsonFromSnapshot(snapshot: MarketSnapshot): Record<string, unknown> {
  return {
    iconUrl: snapshot.iconUrl,
    subcategory: snapshot.subcategory,
    metadata: snapshot.metadata,
    sourcePriceFields: snapshot.sourcePriceFields,
    rawExcerpt: snapshot.rawExcerpt,
    history: snapshot.history,
  };
}

function rawJsonFromEdge(edge: ExchangeRateEdge): Record<string, unknown> {
  return {
    fromPriceEx: edge.fromPriceEx,
    toPriceEx: edge.toPriceEx,
    fromVolumeTraded: edge.fromVolumeTraded,
    toVolumeTraded: edge.toVolumeTraded,
    fromHighestStock: edge.fromHighestStock,
    toHighestStock: edge.toHighestStock,
    fromIconUrl: edge.fromIconUrl,
    toIconUrl: edge.toIconUrl,
    fromMetadata: edge.fromMetadata,
    toMetadata: edge.toMetadata,
  };
}

function cleanMetadata(value: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!value) {
    return {};
  }
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined && entry !== null));
}

function sourceAssetMetadata(
  sourceId: string,
  value: {
    sourceAssetId: string;
    displayName: string;
    category: string;
    subcategory?: string;
    iconUrl?: string;
    metadata?: Record<string, unknown>;
  },
): Record<string, unknown> {
  return {
    [sourceId]: cleanMetadata({
      sourceAssetId: value.sourceAssetId,
      displayName: value.displayName,
      category: value.category,
      subcategory: value.subcategory,
      iconUrl: value.iconUrl,
      ...value.metadata,
    }),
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
    category: existing.category === "exchange" && asset.category !== "exchange" ? asset.category : existing.category,
    subcategory: existing.subcategory ?? asset.subcategory,
    iconUrl: existing.iconUrl ?? asset.iconUrl,
    metadata: {
      ...existing.metadata,
      ...asset.metadata,
    },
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
      subcategory: snapshot.subcategory ?? null,
      iconUrl: snapshot.iconUrl ?? null,
      metadata: sourceAssetMetadata(snapshot.sourceId, {
        sourceAssetId: snapshot.assetId,
        displayName: snapshot.assetName,
        category: snapshot.category,
        subcategory: snapshot.subcategory,
        iconUrl: snapshot.iconUrl,
        metadata: snapshot.metadata,
      }),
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
      category: edge.fromCategory ?? "exchange",
      subcategory: edge.fromSubcategory ?? null,
      iconUrl: edge.fromIconUrl ?? null,
      metadata: sourceAssetMetadata(edge.sourceId, {
        sourceAssetId: edge.fromAssetId,
        displayName: edge.fromAssetName,
        category: edge.fromCategory ?? "exchange",
        subcategory: edge.fromSubcategory,
        iconUrl: edge.fromIconUrl,
        metadata: edge.fromMetadata,
      }),
      firstSeenAt: edge.capturedAt,
      lastSeenAt: edge.capturedAt,
    });
    upsertAsset(rows, {
      canonicalAssetId: canonicalAssetId(edge.sourceId, edge.toAssetId),
      sourceId: edge.sourceId,
      sourceAssetId: edge.toAssetId,
      displayName: edge.toAssetName,
      normalizedName: normalizeAssetName(edge.toAssetName),
      category: edge.toCategory ?? "exchange",
      subcategory: edge.toSubcategory ?? null,
      iconUrl: edge.toIconUrl ?? null,
      metadata: sourceAssetMetadata(edge.sourceId, {
        sourceAssetId: edge.toAssetId,
        displayName: edge.toAssetName,
        category: edge.toCategory ?? "exchange",
        subcategory: edge.toSubcategory,
        iconUrl: edge.toIconUrl,
        metadata: edge.toMetadata,
      }),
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

type HistoryPointWithTime = PricePoint & {
  capturedAt: string;
};

function historyPoints(snapshot: MarketSnapshot): HistoryPointWithTime[] {
  return (snapshot.history ?? []).flatMap((point) => {
    const capturedAt = typeof point.time === "string" ? pointTimeIso(point.time) : null;
    const priceEx = pointNumber(point.priceEx);
    if (!capturedAt || priceEx === null || priceEx <= 0) {
      return [];
    }
    return [{
      ...point,
      capturedAt,
      priceEx,
    }];
  });
}

export function itemHistoryRowsFromState(state: MarketState): ItemHistoryHourlyRow[] {
  const rows = new Map<string, ItemHistoryHourlyRow>();

  for (const snapshot of state.snapshots) {
    const canonicalId = canonicalAssetId(snapshot.sourceId, snapshot.assetId);
    for (const point of historyPoints(snapshot)) {
      const hour = snapshotHour(point.capturedAt);
      const key = `${snapshot.sourceId}:${snapshot.league}:${snapshot.realm}:${snapshot.assetId}:${hour}`;
      const existing = rows.get(key);
      if (existing && String(existing.rawJson.capturedAt) > point.capturedAt) {
        continue;
      }
      rows.set(key, {
        sourceId: snapshot.sourceId,
        league: snapshot.league,
        realm: snapshot.realm,
        assetId: snapshot.assetId,
        canonicalAssetId: canonicalId,
        snapshotHour: hour,
        priceEx: point.priceEx,
        quantity: pointNumber(point.quantity),
        rawJson: {
          capturedAt: point.capturedAt,
          assetName: snapshot.assetName,
          category: snapshot.category,
          sourcePriceFields: snapshot.sourcePriceFields,
        },
      });
    }
  }

  return [...rows.values()].sort((a, b) =>
    a.snapshotHour.localeCompare(b.snapshotHour) ||
    a.sourceId.localeCompare(b.sourceId) ||
    a.assetId.localeCompare(b.assetId),
  );
}

export function dailyMarketStatRowsFromState(state: MarketState): DailyMarketStatRow[] {
  const groups = new Map<string, {
    snapshot: MarketSnapshot;
    canonicalAssetId: string;
    marketDate: string;
    points: HistoryPointWithTime[];
  }>();

  for (const snapshot of state.snapshots) {
    const canonicalId = canonicalAssetId(snapshot.sourceId, snapshot.assetId);
    for (const point of historyPoints(snapshot)) {
      const marketDate = point.capturedAt.slice(0, 10);
      const key = `${snapshot.sourceId}:${snapshot.league}:${snapshot.realm}:${snapshot.assetId}:${marketDate}`;
      const group = groups.get(key) ?? {
        snapshot,
        canonicalAssetId: canonicalId,
        marketDate,
        points: [],
      };
      group.points.push(point);
      groups.set(key, group);
    }
  }

  return [...groups.values()]
    .sort((a, b) =>
      a.marketDate.localeCompare(b.marketDate) ||
      a.snapshot.sourceId.localeCompare(b.snapshot.sourceId) ||
      a.snapshot.assetId.localeCompare(b.snapshot.assetId),
    )
    .map((group) => {
      const points = group.points.sort((a, b) => a.capturedAt.localeCompare(b.capturedAt));
      const prices = points.map((point) => point.priceEx);
      const volume = points.reduce((sum, point) => sum + (pointNumber(point.quantity) ?? 0), 0);
      return {
        sourceId: group.snapshot.sourceId,
        league: group.snapshot.league,
        realm: group.snapshot.realm,
        assetId: group.snapshot.assetId,
        canonicalAssetId: group.canonicalAssetId,
        marketDate: group.marketDate,
        openEx: points[0].priceEx,
        highEx: Math.max(...prices),
        lowEx: Math.min(...prices),
        closeEx: points[points.length - 1].priceEx,
        volume: volume > 0 ? volume : null,
        rawJson: {
          assetName: group.snapshot.assetName,
          category: group.snapshot.category,
          pointCount: points.length,
          firstCapturedAt: points[0].capturedAt,
          lastCapturedAt: points[points.length - 1].capturedAt,
        },
      };
    });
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
