import { scanCrossCurrencyFlips } from "@/lib/strategies/crossCurrencyFlip";
import { scanRecipe3To1 } from "@/lib/strategies/recipe3to1";
import { scanTriangularAndMultiHop } from "@/lib/strategies/triangularArbitrage";
import type { MarketState, ScanOptions, Strategy } from "@/lib/types";

const ROI_RANK_BUCKET = 0.002;

export function compareRankedStrategies(
  a: Pick<Strategy, "id" | "netRoi" | "predictionScore">,
  b: Pick<Strategy, "id" | "netRoi" | "predictionScore">,
): number {
  const bucketDelta = Math.round(b.netRoi / ROI_RANK_BUCKET) - Math.round(a.netRoi / ROI_RANK_BUCKET);
  if (bucketDelta !== 0) {
    return bucketDelta;
  }
  const scoreDelta = b.predictionScore - a.predictionScore;
  if (scoreDelta !== 0) {
    return scoreDelta;
  }
  return a.id.localeCompare(b.id);
}

export function scanStrategies(state: MarketState, options: ScanOptions = {}): Strategy[] {
  const requestedTop = Math.floor(options.top ?? 20);
  const top = Number.isFinite(requestedTop) ? Math.max(1, requestedTop) : 20;
  const strategies = [
    ...scanRecipe3To1(state, options),
    ...scanCrossCurrencyFlips(state, options),
    ...scanTriangularAndMultiHop(state, options),
  ];
  return strategies
    .filter((strategy) => Number.isFinite(strategy.netRoi) && strategy.netRoi > 0)
    .sort(compareRankedStrategies)
    .slice(0, top);
}
