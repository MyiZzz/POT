import { scanCrossCurrencyFlips } from "@/lib/strategies/crossCurrencyFlip";
import { attachLagResilience } from "@/lib/strategies/lagResilience";
import { scanRecipe3To1 } from "@/lib/strategies/recipe3to1";
import { scanTriangularAndMultiHop } from "@/lib/strategies/triangularArbitrage";
import type { MarketState, ScanOptions, Strategy } from "@/lib/types";

const ROI_RANK_BUCKET = 0.002;
const REFERENCE_PROFIT_PER_STEP_EX = 10;

type RankableStrategy = Pick<Strategy, "id" | "netRoi" | "predictionScore"> & {
  netProfitEx?: number;
  fillProbabilityEstimate?: number;
  steps?: Pick<Strategy, "steps">["steps"];
};

function strategyRankUtility(strategy: RankableStrategy): number {
  const safeRoi = Number.isFinite(strategy.netRoi) ? Math.min(Math.max(strategy.netRoi, -1), 5) : -1;
  if (strategy.netProfitEx === undefined || !Number.isFinite(strategy.netProfitEx)) {
    return safeRoi;
  }
  const fillProb = strategy.fillProbabilityEstimate !== undefined && Number.isFinite(strategy.fillProbabilityEstimate)
    ? Math.min(Math.max(strategy.fillProbabilityEstimate, 0.05), 1)
    : 0.65;
  const stepCount = Math.max(1, strategy.steps?.length ?? 2);
  const expectedProfitPerStep = Math.max(0, strategy.netProfitEx) * fillProb / stepCount;
  // Smooth diminishing-returns factor in [0.5, ~1.5] so tiny micro-trades do not outrank real Ex profit.
  const sizeEfficiency = 0.5 + 0.5 * (Math.log1p(expectedProfitPerStep) / Math.log1p(REFERENCE_PROFIT_PER_STEP_EX));
  return safeRoi * sizeEfficiency;
}

export function compareRankedStrategies(
  a: RankableStrategy,
  b: RankableStrategy,
): number {
  const bucketDelta = Math.round(strategyRankUtility(b) / ROI_RANK_BUCKET) - Math.round(strategyRankUtility(a) / ROI_RANK_BUCKET);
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
  const strategies = attachLagResilience([
    ...scanRecipe3To1(state, options),
    ...scanCrossCurrencyFlips(state, options),
    ...scanTriangularAndMultiHop(state, options),
  ], state);
  return strategies
    .filter((strategy) => Number.isFinite(strategy.netRoi) && strategy.netRoi > 0)
    .filter((strategy) => (options.lagResilientOnly ? strategy.lagResilience?.makerReady === true : true))
    .sort(compareRankedStrategies)
    .slice(0, top);
}
