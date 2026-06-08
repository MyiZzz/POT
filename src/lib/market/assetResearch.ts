import { findMarketAssetDetail, type MarketAssetDetail } from "@/lib/market/browser";
import { buildQuantSignalsForAsset, type QuantSignal } from "@/lib/quant/signals";
import type { MarketState, RawSample, Strategy } from "@/lib/types";

export type AssetVolumePoint = {
  time: string;
  volume: number;
};

export type AssetRawSourceRef = Pick<RawSample, "sourceId" | "capturedAt" | "endpoint" | "excerpt"> & {
  statusCode: number | null;
};

export type AssetResearch = MarketAssetDetail & {
  quantSignals: QuantSignal[];
  rawSourceRefs: AssetRawSourceRef[];
  volumeHistory: AssetVolumePoint[];
};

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
    .filter((point) => point.volume > 0);

  return {
    ...detail,
    quantSignals: buildQuantSignalsForAsset(state, detail.assetKey),
    rawSourceRefs,
    volumeHistory,
  };
}
