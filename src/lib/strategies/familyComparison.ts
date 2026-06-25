import { round } from "@/lib/market/currencyUnits";
import { STRATEGY_FAMILY_META } from "@/lib/strategies/familyMeta";
import type { Strategy, StrategyFamilyLabel } from "@/lib/types";

export type StrategyFamilyComparison = {
  label: StrategyFamilyLabel;
  strategyTypes: Strategy["type"][];
  hypotheses: string[];
  expectedEdges: string[];
  benchmarkBaselines: Strategy["type"][];
  candidateCount: number;
  highRiskCount: number;
  highRiskShare: number;
  falsePositiveProxy: number;
  netRoiMin: number;
  medianNetRoi: number;
  maxNetRoi: number;
  averageNetRoi: number;
  averageTotalWearEx: number;
  averageSourceDisagreement: number;
  averageSpreadPersistence: number;
  averageFillProbability: number;
  averageLiquidityScore: number;
  averagePredictionScore: number;
  volumeMinMedianEx: number;
  maxRecommendedSizeMedianEx: number;
  sourceDisagreementProfile: string;
  spreadPersistenceProfile: string;
  liquidityProfile: string;
  fillRiskProfile: string;
  recommendation: "baseline" | "watch" | "reject";
  reason: string;
  bestStrategyId: string | null;
  bestStrategyTitle: string | null;
  bestStrategyType: Strategy["type"] | null;
};

export type StrategyFamilyComparisonSummary = {
  totalCandidates: number;
  families: StrategyFamilyComparison[];
  baselineCandidateCount: number;
  experimentalCandidateCount: number;
  experimentalShare: number;
};

const FAMILY_LABELS: StrategyFamilyLabel[] = ["baseline", "experimental"];
const STRATEGY_TYPES: Strategy["type"][] = [
  "recipe_3_to_1",
  "cross_currency_flip",
  "triangular",
  "quadrilateral",
  "multi_hop",
];

function median(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function average(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function uniqueValues<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function strategyTypesFor(label: StrategyFamilyLabel): Strategy["type"][] {
  return STRATEGY_TYPES.filter((type) => STRATEGY_FAMILY_META[type].label === label);
}

function liquidityProfileFor(strategies: Strategy[], averageLiquidityScore: number, volumeMinMedianEx: number): string {
  if (strategies.length === 0) {
    return "No candidates survived filters.";
  }
  const depth = averageLiquidityScore >= 70 ? "deep" : averageLiquidityScore >= 45 ? "moderate" : "thin";
  return `${depth} liquidity: average score ${round(averageLiquidityScore)}, median capacity floor ${round(volumeMinMedianEx)} Ex.`;
}

function fillRiskProfileFor(strategies: Strategy[], averageFillProbability: number, falsePositiveProxy: number): string {
  if (strategies.length === 0) {
    return "No fill-risk evidence because no candidates survived filters.";
  }
  const profile = averageFillProbability >= 0.65 ? "lower" : averageFillProbability >= 0.5 ? "moderate" : "elevated";
  return `${profile} fill risk: average fill ${round(averageFillProbability * 100)}%, high-risk proxy ${round(falsePositiveProxy * 100)}%.`;
}

function spreadPersistenceProfileFor(strategies: Strategy[], averageSpreadPersistence: number): string {
  if (strategies.length === 0) {
    return "No spread-persistence evidence because no candidates survived filters.";
  }
  const profile = averageSpreadPersistence >= 0.65 ? "durable" : averageSpreadPersistence >= 0.45 ? "moderate" : "fragile";
  return `${profile} spread persistence: average proxy ${round(averageSpreadPersistence * 100)}%.`;
}

function sourceDisagreementProfileFor(strategies: Strategy[], averageSourceDisagreement: number): string {
  if (strategies.length === 0) {
    return "No source-disagreement evidence because no candidates survived filters.";
  }
  const profile = averageSourceDisagreement >= 0.12 ? "elevated" : averageSourceDisagreement >= 0.05 ? "moderate" : "low";
  return `${profile} source disagreement: average proxy ${round(averageSourceDisagreement * 100)}% across surviving candidates.`;
}

function recommendationFor(
  label: StrategyFamilyLabel,
  strategies: Strategy[],
  averageFillProbability: number,
  averageLiquidityScore: number,
  falsePositiveProxy: number,
): Pick<StrategyFamilyComparison, "recommendation" | "reason"> {
  if (label === "baseline") {
    return {
      recommendation: "baseline",
      reason: "Baseline family; keep visible while individual candidates pass normal scanner filters.",
    };
  }
  if (strategies.length === 0) {
    return {
      recommendation: "reject",
      reason: "No experimental candidates survived current filters.",
    };
  }
  if (averageFillProbability >= 0.5 && averageLiquidityScore >= 45 && falsePositiveProxy <= 0.6) {
    return {
      recommendation: "watch",
      reason: "Experimental candidates clear scanner-quality thresholds but remain separate from baseline promotion.",
    };
  }
  return {
    recommendation: "reject",
    reason: "Experimental candidates need stronger fill, liquidity, or high-risk evidence before watchlist treatment.",
  };
}

function familyComparison(label: StrategyFamilyLabel, strategies: Strategy[]): StrategyFamilyComparison {
  const familyStrategies = strategies.filter((strategy) => strategy.familyLabel === label);
  const best = [...familyStrategies].sort((a, b) => b.netRoi - a.netRoi)[0] ?? null;
  const highRiskCount = familyStrategies.filter((strategy) => strategy.riskLevel === "high").length;
  const strategyTypes = strategyTypesFor(label);
  const benchmarkBaselines = uniqueValues(strategyTypes.map((type) => STRATEGY_FAMILY_META[type].benchmarkBaseline).filter((type): type is Strategy["type"] => type !== null));
  const netRois = familyStrategies.map((strategy) => strategy.netRoi);
  const averageFillProbability = average(familyStrategies.map((strategy) => strategy.fillProbabilityEstimate));
  const averageLiquidityScore = average(familyStrategies.map((strategy) => strategy.liquidityScore));
  const averageSourceDisagreement = average(familyStrategies.map((strategy) => strategy.sourceDisagreement));
  const averageSpreadPersistence = average(familyStrategies.map((strategy) => strategy.spreadPersistence));
  const falsePositiveProxy = familyStrategies.length ? highRiskCount / familyStrategies.length : 0;
  const volumeMinMedianEx = median(familyStrategies.map((strategy) => strategy.volumeMinEx));
  const maxRecommendedSizeMedianEx = median(familyStrategies.map((strategy) => strategy.maxRecommendedSizeEx));
  const recommendation = recommendationFor(
    label,
    familyStrategies,
    averageFillProbability,
    averageLiquidityScore,
    falsePositiveProxy,
  );

  return {
    label,
    strategyTypes,
    hypotheses: strategyTypes.map((type) => STRATEGY_FAMILY_META[type].hypothesis),
    expectedEdges: strategyTypes.map((type) => STRATEGY_FAMILY_META[type].expectedEdge),
    benchmarkBaselines,
    candidateCount: familyStrategies.length,
    highRiskCount,
    highRiskShare: round(familyStrategies.length ? highRiskCount / familyStrategies.length : 0),
    falsePositiveProxy: round(falsePositiveProxy),
    netRoiMin: round(netRois.length ? Math.min(...netRois) : 0),
    medianNetRoi: round(median(netRois)),
    maxNetRoi: round(netRois.length ? Math.max(...netRois) : 0),
    averageNetRoi: round(average(netRois)),
    averageTotalWearEx: round(average(familyStrategies.map((strategy) => strategy.wear.totalWearEx))),
    averageSourceDisagreement: round(averageSourceDisagreement),
    averageSpreadPersistence: round(averageSpreadPersistence),
    averageFillProbability: round(averageFillProbability),
    averageLiquidityScore: round(averageLiquidityScore),
    averagePredictionScore: round(average(familyStrategies.map((strategy) => strategy.predictionScore))),
    volumeMinMedianEx: round(volumeMinMedianEx),
    maxRecommendedSizeMedianEx: round(maxRecommendedSizeMedianEx),
    sourceDisagreementProfile: sourceDisagreementProfileFor(familyStrategies, averageSourceDisagreement),
    spreadPersistenceProfile: spreadPersistenceProfileFor(familyStrategies, averageSpreadPersistence),
    liquidityProfile: liquidityProfileFor(familyStrategies, averageLiquidityScore, volumeMinMedianEx),
    fillRiskProfile: fillRiskProfileFor(familyStrategies, averageFillProbability, falsePositiveProxy),
    recommendation: recommendation.recommendation,
    reason: recommendation.reason,
    bestStrategyId: best?.id ?? null,
    bestStrategyTitle: best?.title ?? null,
    bestStrategyType: best?.type ?? null,
  };
}

export function summarizeStrategyFamilies(strategies: Strategy[]): StrategyFamilyComparisonSummary {
  const families = FAMILY_LABELS.map((label) => familyComparison(label, strategies));
  const baselineCandidateCount = families.find((family) => family.label === "baseline")?.candidateCount ?? 0;
  const experimentalCandidateCount = families.find((family) => family.label === "experimental")?.candidateCount ?? 0;

  return {
    totalCandidates: strategies.length,
    families,
    baselineCandidateCount,
    experimentalCandidateCount,
    experimentalShare: round(strategies.length ? experimentalCandidateCount / strategies.length : 0),
  };
}
