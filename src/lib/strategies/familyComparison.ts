import { round } from "@/lib/market/currencyUnits";
import type { Strategy, StrategyFamilyLabel } from "@/lib/types";

export type StrategyFamilyComparison = {
  label: StrategyFamilyLabel;
  candidateCount: number;
  highRiskCount: number;
  highRiskShare: number;
  medianNetRoi: number;
  maxNetRoi: number;
  averageNetRoi: number;
  averageTotalWearEx: number;
  averageFillProbability: number;
  averageLiquidityScore: number;
  averagePredictionScore: number;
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

function familyComparison(label: StrategyFamilyLabel, strategies: Strategy[]): StrategyFamilyComparison {
  const familyStrategies = strategies.filter((strategy) => strategy.familyLabel === label);
  const best = [...familyStrategies].sort((a, b) => b.netRoi - a.netRoi)[0] ?? null;
  const highRiskCount = familyStrategies.filter((strategy) => strategy.riskLevel === "high").length;

  return {
    label,
    candidateCount: familyStrategies.length,
    highRiskCount,
    highRiskShare: round(familyStrategies.length ? highRiskCount / familyStrategies.length : 0),
    medianNetRoi: round(median(familyStrategies.map((strategy) => strategy.netRoi))),
    maxNetRoi: round(familyStrategies.length ? Math.max(...familyStrategies.map((strategy) => strategy.netRoi)) : 0),
    averageNetRoi: round(average(familyStrategies.map((strategy) => strategy.netRoi))),
    averageTotalWearEx: round(average(familyStrategies.map((strategy) => strategy.wear.totalWearEx))),
    averageFillProbability: round(average(familyStrategies.map((strategy) => strategy.fillProbabilityEstimate))),
    averageLiquidityScore: round(average(familyStrategies.map((strategy) => strategy.liquidityScore))),
    averagePredictionScore: round(average(familyStrategies.map((strategy) => strategy.predictionScore))),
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
