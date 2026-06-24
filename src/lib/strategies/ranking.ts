import { scanCrossCurrencyFlips } from "@/lib/strategies/crossCurrencyFlip";
import { scanRecipe3To1 } from "@/lib/strategies/recipe3to1";
import { scanTriangularAndMultiHop } from "@/lib/strategies/triangularArbitrage";
import type { MarketState, ScanOptions, Strategy } from "@/lib/types";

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
    .sort((a, b) => {
      const roiDelta = b.netRoi - a.netRoi;
      if (Math.abs(roiDelta) > 0.002) {
        return roiDelta;
      }
      return b.predictionScore - a.predictionScore;
    })
    .slice(0, top);
}
