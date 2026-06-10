import { round } from "@/lib/market/currencyUnits";
import { scanStrategies } from "@/lib/strategies/ranking";
import type { MarketState, ScanOptions, Strategy, StrategyType } from "@/lib/types";

export type StrategyBenchmarkFamily = {
  type: StrategyType;
  label: "baseline" | "experimental";
  hypothesis: string;
  benchmarkBaseline: StrategyType | null;
  candidateCount: number;
  promotedCount: number;
  rejectedCount: number;
  netRoiMin: number;
  netRoiMedian: number;
  netRoiMax: number;
  averageNetRoi: number;
  averageTotalWearEx: number;
  averageFillProbability: number;
  averageLiquidityScore: number;
  averagePredictionScore: number;
  highRiskCount: number;
  falsePositiveProxy: number;
  freshnessSensitivityMinutes: number;
  recommendation: "promote" | "watch" | "reject" | "baseline";
  reason: string;
};

export type StrategyBenchmarkReport = {
  generatedAt: string;
  league: string;
  realm: string;
  benchmarkBaseline: StrategyType;
  totalCandidates: number;
  promotedCandidates: number;
  families: StrategyBenchmarkFamily[];
  notes: string[];
};

const BENCHMARK_META: Record<StrategyType, Pick<StrategyBenchmarkFamily, "label" | "hypothesis" | "benchmarkBaseline">> = {
  recipe_3_to_1: {
    label: "baseline",
    hypothesis: "Static 3:1 recipe spreads remain actionable when source prices, liquidity, and wear stay conservative.",
    benchmarkBaseline: null,
  },
  cross_currency_flip: {
    label: "baseline",
    hypothesis: "Cross-source or endpoint disagreement can surface manual spread candidates, but disagreement is also the main risk.",
    benchmarkBaseline: null,
  },
  triangular: {
    label: "baseline",
    hypothesis: "Three-leg exchange cycles are the primary graph baseline because route length is short enough for manual validation.",
    benchmarkBaseline: null,
  },
  quadrilateral: {
    label: "experimental",
    hypothesis: "Four-leg cycles may expand candidate coverage if added leg wear is offset by stronger route-implied pricing.",
    benchmarkBaseline: "triangular",
  },
  multi_hop: {
    label: "experimental",
    hypothesis: "Five-hop cycles can expose research edges but should stay experimental until fill risk and liquidity survive benchmarking.",
    benchmarkBaseline: "triangular",
  },
};

const STRATEGY_TYPES: StrategyType[] = [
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

function recommendationFor(type: StrategyType, strategies: Strategy[], baselineMedian: number): Pick<StrategyBenchmarkFamily, "recommendation" | "reason"> {
  if (BENCHMARK_META[type].label === "baseline") {
    return {
      recommendation: "baseline",
      reason: "Baseline family; keep in the main scan while individual candidates pass normal filters.",
    };
  }
  if (strategies.length === 0) {
    return {
      recommendation: "reject",
      reason: "No candidates survived current filters.",
    };
  }

  const netRois = strategies.map((strategy) => strategy.netRoi);
  const liquidity = average(strategies.map((strategy) => strategy.liquidityScore));
  const fill = average(strategies.map((strategy) => strategy.fillProbabilityEstimate));
  const highRiskShare = strategies.filter((strategy) => strategy.riskLevel === "high").length / strategies.length;
  const medianRoi = median(netRois);

  if (medianRoi >= baselineMedian * 0.85 && liquidity >= 60 && fill >= 0.55 && highRiskShare <= 0.35) {
    return {
      recommendation: "watch",
      reason: "Candidate quality is close to the triangular baseline, but it still needs persistence checks before promotion.",
    };
  }
  return {
    recommendation: "reject",
    reason: "Current ROI, liquidity, fill-risk, or high-risk mix is weaker than the triangular baseline.",
  };
}

function summarizeFamily(type: StrategyType, strategies: Strategy[], baselineMedian: number): StrategyBenchmarkFamily {
  const meta = BENCHMARK_META[type];
  const netRois = strategies.map((strategy) => strategy.netRoi);
  const highRiskCount = strategies.filter((strategy) => strategy.riskLevel === "high").length;
  const recommendation = recommendationFor(type, strategies, baselineMedian);
  return {
    type,
    label: meta.label,
    hypothesis: meta.hypothesis,
    benchmarkBaseline: meta.benchmarkBaseline,
    candidateCount: strategies.length,
    promotedCount: recommendation.recommendation === "baseline" || recommendation.recommendation === "promote" ? strategies.length : 0,
    rejectedCount: recommendation.recommendation === "reject" ? strategies.length : 0,
    netRoiMin: round(netRois.length ? Math.min(...netRois) : 0),
    netRoiMedian: round(median(netRois)),
    netRoiMax: round(netRois.length ? Math.max(...netRois) : 0),
    averageNetRoi: round(average(netRois)),
    averageTotalWearEx: round(average(strategies.map((strategy) => strategy.wear.totalWearEx))),
    averageFillProbability: round(average(strategies.map((strategy) => strategy.fillProbabilityEstimate))),
    averageLiquidityScore: round(average(strategies.map((strategy) => strategy.liquidityScore))),
    averagePredictionScore: round(average(strategies.map((strategy) => strategy.predictionScore))),
    highRiskCount,
    falsePositiveProxy: strategies.length ? round(highRiskCount / strategies.length) : 0,
    freshnessSensitivityMinutes: strategies.length ? Math.max(...strategies.map((strategy) => strategy.freshnessMinutes)) : 0,
    recommendation: recommendation.recommendation,
    reason: recommendation.reason,
  };
}

export function buildStrategyBenchmarkReport(state: MarketState, options: ScanOptions = {}): StrategyBenchmarkReport {
  const candidateOptions = {
    ...options,
    top: options.top ?? 250,
    minRoi: options.minRoi ?? 0.02,
    minLiquidity: options.minLiquidity ?? 10,
  };
  const candidates = scanStrategies(state, candidateOptions);
  const triangular = candidates.filter((strategy) => strategy.type === "triangular");
  const baselineMedian = median(triangular.map((strategy) => strategy.netRoi));
  const families = STRATEGY_TYPES.map((type) =>
    summarizeFamily(type, candidates.filter((strategy) => strategy.type === type), baselineMedian),
  );

  return {
    generatedAt: state.refreshedAt,
    league: state.league,
    realm: state.realm,
    benchmarkBaseline: "triangular",
    totalCandidates: candidates.length,
    promotedCandidates: families.reduce((sum, family) => sum + family.promotedCount, 0),
    families,
    notes: [
      "Benchmark is research-only and never executes trades.",
      "Experimental families remain separate from baseline promotion until persistence and fill-risk are verified.",
    ],
  };
}
