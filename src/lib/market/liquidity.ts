import { clamp } from "@/lib/market/currencyUnits";
import type { MarketSnapshot } from "@/lib/types";

export function liquidityScoreForSnapshot(snapshot: MarketSnapshot): number {
  const supply = snapshot.supply ?? 0;
  const volume = snapshot.volume24h ?? 0;
  const supplyScore = clamp(Math.log10(supply + 1) / 4, 0, 1);
  const volumeScore = clamp(Math.log10(volume + 1) / 5, 0, 1);
  return Math.round((supplyScore * 0.45 + volumeScore * 0.35 + snapshot.confidence * 0.2) * 100);
}

export function liquidityScoreForPair(a: MarketSnapshot, b: MarketSnapshot): number {
  return Math.min(liquidityScoreForSnapshot(a), liquidityScoreForSnapshot(b));
}
