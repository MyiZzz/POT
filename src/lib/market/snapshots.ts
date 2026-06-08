import type { MarketSnapshot, PricePoint } from "@/lib/types";

const SOURCE_PRIORITY: Record<string, number> = {
  poe2scout: 3,
  poe_ninja: 2,
  poe2db: 1,
};

export function assetKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function minutesBetween(laterIso: string, earlierIso: string): number {
  return Math.max(0, Math.round((Date.parse(laterIso) - Date.parse(earlierIso)) / 60_000));
}

export function freshnessMinutes(snapshot: MarketSnapshot, generatedAt: string): number {
  return minutesBetween(generatedAt, snapshot.capturedAt);
}

export function groupSnapshotsByName(snapshots: MarketSnapshot[]): Map<string, MarketSnapshot[]> {
  const groups = new Map<string, MarketSnapshot[]>();
  for (const snapshot of snapshots) {
    const key = assetKey(snapshot.assetName);
    groups.set(key, [...(groups.get(key) ?? []), snapshot]);
  }
  return groups;
}

export function pickBestSnapshot(snapshots: MarketSnapshot[]): MarketSnapshot | undefined {
  return [...snapshots].sort((a, b) => {
    const sourceDelta = (SOURCE_PRIORITY[b.sourceId] ?? 0) - (SOURCE_PRIORITY[a.sourceId] ?? 0);
    if (sourceDelta !== 0) {
      return sourceDelta;
    }
    const confidenceDelta = b.confidence - a.confidence;
    if (confidenceDelta !== 0) {
      return confidenceDelta;
    }
    return Date.parse(b.capturedAt) - Date.parse(a.capturedAt);
  })[0];
}

export function findBestSnapshotByName(snapshots: MarketSnapshot[], name: string): MarketSnapshot | undefined {
  return pickBestSnapshot(groupSnapshotsByName(snapshots).get(assetKey(name)) ?? []);
}

export function sourceDisagreement(snapshots: MarketSnapshot[]): number {
  const usable = snapshots.filter((snapshot) => Number.isFinite(snapshot.priceEx) && snapshot.priceEx > 0);
  if (usable.length <= 1) {
    return 0;
  }
  const prices = usable.map((snapshot) => snapshot.priceEx);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const mid = (min + max) / 2;
  return mid > 0 ? (max - min) / mid : 0;
}

export function priceSeries(snapshot: MarketSnapshot): PricePoint[] {
  const history = snapshot.history ?? [];
  const current = {
    time: snapshot.capturedAt,
    priceEx: snapshot.priceEx,
    quantity: snapshot.supply,
  };
  const merged = [...history, current]
    .filter((point) => Number.isFinite(point.priceEx) && point.priceEx > 0)
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  const seen = new Set<string>();
  return merged.filter((point) => {
    const key = `${point.time}:${point.priceEx}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

export function latestRefreshTime(snapshots: MarketSnapshot[]): string | null {
  if (snapshots.length === 0) {
    return null;
  }
  return snapshots.reduce((latest, snapshot) => (Date.parse(snapshot.capturedAt) > Date.parse(latest) ? snapshot.capturedAt : latest), snapshots[0].capturedAt);
}
