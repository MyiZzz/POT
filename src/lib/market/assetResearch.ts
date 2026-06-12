import { findMarketAssetDetail, type MarketAssetDetail } from "@/lib/market/browser";
import { buildQuantSignalsForAsset, type QuantSignal } from "@/lib/quant/signals";
import type { MarketState, RawSample, Strategy } from "@/lib/types";

export type AssetVolumePoint = {
  time: string;
  volume: number;
};

export type AssetDailyOhlcPoint = {
  day: string;
  openEx: number;
  highEx: number;
  lowEx: number;
  closeEx: number;
  volume: number;
};

export type AssetRawSourceRef = Pick<RawSample, "sourceId" | "capturedAt" | "endpoint" | "excerpt"> & {
  statusCode: number | null;
};

export type AssetResearch = MarketAssetDetail & {
  quantSignals: QuantSignal[];
  rawSourceRefs: AssetRawSourceRef[];
  volumeHistory: AssetVolumePoint[];
  dailyOhlcHistory: AssetDailyOhlcPoint[];
};

export function dailyOhlcFromHistory(
  history: MarketAssetDetail["history"],
): AssetDailyOhlcPoint[] {
  const groups = new Map<string, { timestamp: number; priceEx: number; volume: number }[]>();
  for (const point of history) {
    const timestamp = Date.parse(point.time);
    if (!Number.isFinite(timestamp) || !Number.isFinite(point.priceEx) || point.priceEx <= 0) {
      continue;
    }
    const day = new Date(timestamp).toISOString().slice(0, 10);
    const values = groups.get(day) ?? [];
    values.push({ timestamp, priceEx: point.priceEx, volume: point.quantity ?? 0 });
    groups.set(day, values);
  }

  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, values]) => {
      const ordered = [...values].sort((a, b) => a.timestamp - b.timestamp);
      return {
        day,
        openEx: ordered[0].priceEx,
        highEx: Math.max(...ordered.map((value) => value.priceEx)),
        lowEx: Math.min(...ordered.map((value) => value.priceEx)),
        closeEx: ordered[ordered.length - 1].priceEx,
        volume: ordered.reduce((sum, value) => sum + value.volume, 0),
      };
    });
}

export function buildAssetResearch(
  state: MarketState,
  assetKey: string,
  strategies?: Strategy[],
): AssetResearch | null {
  const detail = findMarketAssetDetail(state, assetKey, strategies);
  if (!detail) {
    return null;
  }

  const sourceIds = new Set(detail.sourceIds);
  const rawSourceRefs = state.rawSamples
    .filter((sample) => sourceIds.has(sample.sourceId))
    .map((sample) => ({
      sourceId: sample.sourceId,
      capturedAt: sample.capturedAt,
      endpoint: sample.endpoint,
      statusCode: sample.statusCode ?? null,
      excerpt: sample.excerpt,
    }))
    .sort((a, b) => a.sourceId.localeCompare(b.sourceId) || Date.parse(b.capturedAt) - Date.parse(a.capturedAt));

  const volumeHistory = detail.history
    .map((point) => ({
      time: point.time,
      volume: point.quantity ?? 0,
    }))
    .filter((point) => point.volume > 0)
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));

  return {
    ...detail,
    quantSignals: buildQuantSignalsForAsset(state, detail.assetKey),
    rawSourceRefs,
    volumeHistory,
    dailyOhlcHistory: dailyOhlcFromHistory(detail.history),
  };
}
