import { runDryRun } from "@/lib/simulation/dryRun";
import { loadMarketState } from "@/lib/storage";
import type { MarketSnapshot, MarketState, PricePoint, Strategy } from "@/lib/types";

export type MarketPriceUnit = "ex" | "div" | "chaos";
export type MarketSortKey = "volume" | "price" | "updated" | "confidence" | "name" | "spread";

export type SourcePriceInput = {
  sourceId: string;
  priceEx: number;
  priceDiv?: number | null;
  priceChaos?: number | null;
};

export type MarketPriceQuote = {
  unit: MarketPriceUnit;
  label: string;
  value: number | null;
};

export type MarketMover = {
  assetKey: string;
  assetName: string;
  category: string;
  iconUrl: string | null;
  fromTime: string;
  toTime: string;
  fromPriceEx: number;
  toPriceEx: number;
  toPriceDiv: number | null;
  toPriceChaos: number | null;
  changeEx: number;
  changePercent: number;
  latestQuantity: number | null;
  quantityChangePercent: number | null;
};

export type MarketMovers = {
  gainers: MarketMover[];
  decliners: MarketMover[];
  volumeExpansion: MarketMover[];
};

export type MarketAssetSummary = {
  assetKey: string;
  sourceId: string;
  assetId: string;
  assetName: string;
  category: string;
  iconUrl: string | null;
  latestCapturedAt: string;
  priceEx: number;
  priceDiv: number | null;
  priceChaos: number | null;
  volume24h: number | null;
  supply: number | null;
  demand: number | null;
  confidence: number;
  sourceCount: number;
  sourceIds: string[];
  sourceSpreads: Record<MarketPriceUnit, SourcePriceSpread | null>;
  history: PricePoint[];
};

export type SourceComparison = {
  sourceId: string;
  assetId: string;
  capturedAt: string;
  priceEx: number;
  priceDiv: number | null;
  priceChaos: number | null;
  volume24h: number | null;
  confidence: number;
};

export type SourcePriceSpread = {
  unit: MarketPriceUnit;
  label: string;
  availableSources: number;
  totalSources: number;
  low: { sourceId: string; value: number };
  high: { sourceId: string; value: number };
  delta: number;
  percent: number;
};

export type SourcePriceDelta = {
  value: number;
  delta: number;
  percent: number;
  isLow: boolean;
  isHigh: boolean;
};

export type MarketAssetDetail = MarketAssetSummary & {
  sourceComparisons: SourceComparison[];
  relatedStrategies: Strategy[];
};

export type MarketBrowserData = {
  state: MarketState;
  assets: MarketAssetSummary[];
  categories: { category: string; count: number }[];
};

function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function marketAssetKey(snapshot: Pick<MarketSnapshot, "sourceId" | "assetId">): string {
  return `${snapshot.sourceId}:${snapshot.assetId}`;
}

function groupKey(snapshot: MarketSnapshot): string {
  return `${normalizeName(snapshot.assetName)}:${snapshot.category}`;
}

function latestSnapshot(snapshots: MarketSnapshot[]): MarketSnapshot {
  if (snapshots.length <= 1) {
    return snapshots[0];
  }
  let best = snapshots[0];
  let bestMs = Date.parse(best.capturedAt);
  for (let index = 1; index < snapshots.length; index += 1) {
    const candidate = snapshots[index];
    const ms = Date.parse(candidate.capturedAt);
    if (ms > bestMs) {
      best = candidate;
      bestMs = ms;
    }
  }
  return best;
}

function latestSnapshotsBySource(snapshots: MarketSnapshot[]): MarketSnapshot[] {
  if (snapshots.length <= 1) {
    return snapshots;
  }
  const bySource = new Map<string, { snapshot: MarketSnapshot; ms: number }>();
  for (const snapshot of snapshots) {
    const ms = Date.parse(snapshot.capturedAt);
    const current = bySource.get(snapshot.sourceId);
    if (!current || ms > current.ms) {
      bySource.set(snapshot.sourceId, { snapshot, ms });
    }
  }
  return [...bySource.values()]
    .map((entry) => entry.snapshot)
    .sort((a, b) => a.sourceId.localeCompare(b.sourceId));
}

function sourceSpreadsFromSnapshots(snapshots: MarketSnapshot[]): Record<MarketPriceUnit, SourcePriceSpread | null> {
  if (snapshots.length < 2) {
    return { ex: null, div: null, chaos: null };
  }
  const latestBySource = latestSnapshotsBySource(snapshots);
  return {
    ex: sourcePriceSpread(latestBySource, "ex"),
    div: sourcePriceSpread(latestBySource, "div"),
    chaos: sourcePriceSpread(latestBySource, "chaos"),
  };
}

function historyFromSnapshots(snapshots: MarketSnapshot[]): PricePoint[] {
  const byTime = new Map<string, { point: PricePoint; ms: number }>();
  let ordered = true;
  let lastMs = -Infinity;
  for (const snapshot of snapshots) {
    const list = snapshot.history?.length
      ? snapshot.history
      : [{ time: snapshot.capturedAt, priceEx: snapshot.priceEx, quantity: snapshot.supply }];
    for (const point of list) {
      const existing = byTime.get(point.time);
      const ms = existing ? existing.ms : Date.parse(point.time);
      if (existing) {
        existing.point = point;
      } else {
        if (ms < lastMs) {
          ordered = false;
        }
        lastMs = ms;
        byTime.set(point.time, { point, ms });
      }
    }
  }
  const entries = [...byTime.values()];
  if (!ordered) {
    entries.sort((a, b) => a.ms - b.ms);
  }
  return entries.map((entry) => entry.point);
}

export function compareMarketAssetsByVolume(
  a: Pick<MarketAssetSummary, "assetKey" | "assetName" | "volume24h">,
  b: Pick<MarketAssetSummary, "assetKey" | "assetName" | "volume24h">,
): number {
  const bucketDelta = Math.round((b.volume24h ?? 0) * 1000) - Math.round((a.volume24h ?? 0) * 1000);
  if (bucketDelta !== 0) {
    return bucketDelta;
  }
  return a.assetName.localeCompare(b.assetName) || a.assetKey.localeCompare(b.assetKey);
}

export function summarizeMarketAssets(state: MarketState): MarketAssetSummary[] {
  const groups = new Map<string, MarketSnapshot[]>();
  for (const snapshot of state.snapshots) {
    const key = groupKey(snapshot);
    const snapshots = groups.get(key) ?? [];
    snapshots.push(snapshot);
    groups.set(key, snapshots);
  }

  return [...groups.values()]
    .map((snapshots) => {
      const latest = latestSnapshot(snapshots);
      const sourceIds = [...new Set(snapshots.map((snapshot) => snapshot.sourceId))].sort();
      return {
        assetKey: marketAssetKey(latest),
        sourceId: latest.sourceId,
        assetId: latest.assetId,
        assetName: latest.assetName,
        category: latest.category,
        iconUrl: latest.iconUrl ?? snapshots.find((snapshot) => snapshot.iconUrl)?.iconUrl ?? null,
        latestCapturedAt: latest.capturedAt,
        priceEx: latest.priceEx,
        priceDiv: latest.priceDiv ?? null,
        priceChaos: latest.priceChaos ?? null,
        volume24h: latest.volume24h ?? null,
        supply: latest.supply ?? null,
        demand: latest.demand ?? null,
        confidence: latest.confidence,
        sourceCount: sourceIds.length,
        sourceIds,
        sourceSpreads: sourceSpreadsFromSnapshots(snapshots),
        history: historyFromSnapshots(snapshots),
      };
    })
    .sort(compareMarketAssetsByVolume);
}

export function marketCategories(assets: MarketAssetSummary[]): { category: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const asset of assets) {
    counts.set(asset.category, (counts.get(asset.category) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));
}

export function filterMarketAssets(
  assets: MarketAssetSummary[],
  options: { category?: string; query?: string },
): MarketAssetSummary[] {
  const query = options.query?.trim().toLowerCase();
  return assets.filter((asset) => {
    if (options.category && asset.category !== options.category) {
      return false;
    }
    if (query && !asset.assetName.toLowerCase().includes(query) && !asset.assetId.toLowerCase().includes(query)) {
      return false;
    }
    return true;
  });
}

export function parseMarketSortKey(value: string | string[] | undefined): MarketSortKey {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === "price" || raw === "updated" || raw === "confidence" || raw === "name" || raw === "spread" ? raw : "volume";
}

export function sortMarketAssets(assets: MarketAssetSummary[], sort: MarketSortKey, unit: MarketPriceUnit = "ex"): MarketAssetSummary[] {
  return [...assets].sort((a, b) => {
    if (sort === "name") {
      return a.assetName.localeCompare(b.assetName);
    }
    if (sort === "price") {
      const aPrice = priceInUnit(a, unit);
      const bPrice = priceInUnit(b, unit);
      if (aPrice === null && bPrice === null) {
        return a.assetName.localeCompare(b.assetName);
      }
      if (aPrice === null) {
        return 1;
      }
      if (bPrice === null) {
        return -1;
      }
      return bPrice - aPrice || a.assetName.localeCompare(b.assetName);
    }
    if (sort === "updated") {
      return Date.parse(b.latestCapturedAt) - Date.parse(a.latestCapturedAt) || a.assetName.localeCompare(b.assetName);
    }
    if (sort === "confidence") {
      return b.confidence - a.confidence || a.assetName.localeCompare(b.assetName);
    }
    if (sort === "spread") {
      return (sourceSpreadInUnit(b, unit)?.percent ?? -1) - (sourceSpreadInUnit(a, unit)?.percent ?? -1) || a.assetName.localeCompare(b.assetName);
    }
    return (b.volume24h ?? 0) - (a.volume24h ?? 0) || a.assetName.localeCompare(b.assetName);
  });
}

function marketMoverForAsset(asset: MarketAssetSummary): MarketMover | null {
  const pricePoints = asset.history
    .filter((point) => Number.isFinite(Date.parse(point.time)) && Number.isFinite(point.priceEx) && point.priceEx > 0)
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  if (pricePoints.length < 2) {
    return null;
  }

  const first = pricePoints[0];
  const last = pricePoints[pricePoints.length - 1];
  const quantityPoints = pricePoints.filter((point) => point.quantity !== undefined && Number.isFinite(point.quantity) && point.quantity > 0);
  const firstQuantity = quantityPoints[0]?.quantity ?? null;
  const lastQuantity = quantityPoints[quantityPoints.length - 1]?.quantity ?? asset.volume24h ?? asset.supply ?? null;
  const quantityChangePercent = firstQuantity && lastQuantity !== null ? (lastQuantity - firstQuantity) / firstQuantity : null;

  return {
    assetKey: asset.assetKey,
    assetName: asset.assetName,
    category: asset.category,
    iconUrl: asset.iconUrl,
    fromTime: first.time,
    toTime: last.time,
    fromPriceEx: first.priceEx,
    toPriceEx: last.priceEx,
    toPriceDiv: asset.priceDiv,
    toPriceChaos: asset.priceChaos,
    changeEx: last.priceEx - first.priceEx,
    changePercent: (last.priceEx - first.priceEx) / first.priceEx,
    latestQuantity: lastQuantity,
    quantityChangePercent,
  };
}

export function marketMovers(assets: MarketAssetSummary[], limit = 5): MarketMovers {
  const movers = assets.flatMap((asset) => {
    const mover = marketMoverForAsset(asset);
    return mover ? [mover] : [];
  });
  const byName = (a: MarketMover, b: MarketMover) => a.assetName.localeCompare(b.assetName);
  return {
    gainers: movers
      .filter((mover) => mover.changePercent > 0)
      .sort((a, b) => b.changePercent - a.changePercent || byName(a, b))
      .slice(0, limit),
    decliners: movers
      .filter((mover) => mover.changePercent < 0)
      .sort((a, b) => a.changePercent - b.changePercent || byName(a, b))
      .slice(0, limit),
    volumeExpansion: movers
      .filter((mover) => mover.quantityChangePercent !== null && mover.quantityChangePercent > 0)
      .sort((a, b) => (b.quantityChangePercent ?? -1) - (a.quantityChangePercent ?? -1) || byName(a, b))
      .slice(0, limit),
  };
}

export function parseMarketPriceUnit(value: string | string[] | undefined): MarketPriceUnit {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === "div" || raw === "chaos" ? raw : "ex";
}

export function priceInUnit(asset: Pick<MarketAssetSummary, "priceEx" | "priceDiv" | "priceChaos">, unit: MarketPriceUnit): number | null {
  if (unit === "div") {
    return asset.priceDiv;
  }
  if (unit === "chaos") {
    return asset.priceChaos;
  }
  return asset.priceEx;
}

export function marketPriceUnitLabel(unit: MarketPriceUnit): string {
  return unit === "div" ? "Divine" : unit === "chaos" ? "Chaos" : "Exalted";
}

export function marketPriceQuotes(asset: Pick<MarketAssetSummary, "priceEx" | "priceDiv" | "priceChaos">): MarketPriceQuote[] {
  return [
    { unit: "ex", label: marketPriceUnitLabel("ex"), value: asset.priceEx },
    { unit: "div", label: marketPriceUnitLabel("div"), value: asset.priceDiv },
    { unit: "chaos", label: marketPriceUnitLabel("chaos"), value: asset.priceChaos },
  ];
}

function sourceQuoteValue(source: SourcePriceInput, unit: MarketPriceUnit): number | null {
  if (unit === "div") {
    return source.priceDiv ?? null;
  }
  if (unit === "chaos") {
    return source.priceChaos ?? null;
  }
  return source.priceEx;
}

export function sourceSpreadInUnit(asset: Pick<MarketAssetSummary, "sourceSpreads">, unit: MarketPriceUnit): SourcePriceSpread | null {
  return asset.sourceSpreads[unit];
}

export function sourcePriceSpread(sources: SourcePriceInput[], unit: MarketPriceUnit): SourcePriceSpread | null {
  const quotes = sources
    .map((source) => ({ sourceId: source.sourceId, value: sourceQuoteValue(source, unit) }))
    .filter((quote): quote is { sourceId: string; value: number } => quote.value !== null && Number.isFinite(quote.value) && quote.value > 0)
    .sort((a, b) => a.value - b.value || a.sourceId.localeCompare(b.sourceId));

  if (quotes.length < 2) {
    return null;
  }

  const low = quotes[0];
  const high = quotes[quotes.length - 1];
  const delta = high.value - low.value;
  return {
    unit,
    label: marketPriceUnitLabel(unit),
    availableSources: quotes.length,
    totalSources: sources.length,
    low,
    high,
    delta,
    percent: delta / low.value,
  };
}

export function sourcePriceDelta(source: SourcePriceInput, spread: SourcePriceSpread): SourcePriceDelta | null {
  const value = sourceQuoteValue(source, spread.unit);
  if (value === null || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  const delta = value - spread.low.value;
  return {
    value,
    delta,
    percent: delta / spread.low.value,
    isLow: source.sourceId === spread.low.sourceId && value === spread.low.value,
    isHigh: source.sourceId === spread.high.sourceId && value === spread.high.value,
  };
}

export function findMarketAssetDetail(
  state: MarketState,
  assetKey: string,
  strategies: Strategy[] = runDryRun(state, { top: 80, minRoi: 0.02, minLiquidity: 10 }).strategies,
): MarketAssetDetail | null {
  const assets = summarizeMarketAssets(state);
  const asset = assets.find((candidate) => candidate.assetKey === assetKey);
  if (!asset) {
    return null;
  }
  const normalized = normalizeName(asset.assetName);
  const sourceComparisons = latestSnapshotsBySource(
    state.snapshots.filter((snapshot) => normalizeName(snapshot.assetName) === normalized && snapshot.category === asset.category),
  )
    .map((snapshot) => ({
      sourceId: snapshot.sourceId,
      assetId: snapshot.assetId,
      capturedAt: snapshot.capturedAt,
      priceEx: snapshot.priceEx,
      priceDiv: snapshot.priceDiv ?? null,
      priceChaos: snapshot.priceChaos ?? null,
      volume24h: snapshot.volume24h ?? null,
      confidence: snapshot.confidence,
    }))
    .sort((a, b) => a.sourceId.localeCompare(b.sourceId));
  const relatedStrategies = strategies.filter((strategy) =>
    strategy.sourceRefs.some((ref) => ref.assetId === asset.assetId || normalizeName(ref.assetName ?? "") === normalized),
  );

  return {
    ...asset,
    sourceComparisons,
    relatedStrategies,
  };
}

export async function getMarketBrowserData(): Promise<MarketBrowserData> {
  const state = await loadMarketState(true);
  const assets = summarizeMarketAssets(state);
  return {
    state,
    assets,
    categories: marketCategories(assets),
  };
}
