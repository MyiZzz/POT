import { round } from "@/lib/market/currencyUnits";
import { STRATEGY_FAMILY_META } from "@/lib/strategies/familyMeta";
import { scanStrategies } from "@/lib/strategies/ranking";
import type { BacktestResult, BacktestTrade, MarketState, ScanOptions, Strategy, StrategyType } from "@/lib/types";

export type StrategyBenchmarkPromotionGate = {
  baselineMedianNetRoi: number;
  minimumMedianNetRoi: number;
  medianNetRoiRatio: number;
  minimumAverageLiquidityScore: number;
  minimumAverageFillProbability: number;
  maximumHighRiskShare: number;
  medianRoiPass: boolean;
  liquidityPass: boolean;
  fillPass: boolean;
  highRiskPass: boolean;
  failures: string[];
};

export type StrategyBenchmarkDrawdownEvidence = {
  status: "not_required" | "required_not_run" | "backtested" | "no_backtest_trades";
  maxDrawdown: number | null;
  tradeCount: number;
  winRate: number | null;
  netRoi: number | null;
  from: string | null;
  to: string | null;
  evidenceSource: string | null;
  reason: string;
};

export type StrategyBenchmarkPersistenceEvidence = {
  status: "not_required" | "required_not_run" | "persistent" | "insufficient_windows" | "no_backtest_trades";
  observedWindows: number;
  requiredWindows: number;
  tradeCount: number;
  from: string | null;
  to: string | null;
  evidenceSource: string | null;
  reason: string;
};

export type StrategyBenchmarkFamily = {
  type: StrategyType;
  label: "baseline" | "experimental";
  hypothesis: string;
  expectedEdge: string;
  benchmarkBaseline: StrategyType | null;
  candidateCount: number;
  promotedCount: number;
  rejectedCount: number;
  netRoiMin: number;
  netRoiMedian: number;
  netRoiMax: number;
  averageNetRoi: number;
  averageTotalWearEx: number;
  averageSourceDisagreement: number;
  averageSpreadPersistence: number;
  averageFillProbability: number;
  averageLiquidityScore: number;
  averagePredictionScore: number;
  volumeMinMedianEx: number;
  maxRecommendedSizeMedianEx: number;
  routeEvaluatedSizeCountMedian: number;
  routeSelectedSizeMedianEx: number;
  routeSizingNetRoiMin: number;
  routeSizingNetRoiMax: number;
  routeSizingProfile: string;
  sourceDisagreementProfile: string;
  spreadPersistenceProfile: string;
  liquidityProfile: string;
  fillRiskProfile: string;
  highRiskCount: number;
  falsePositiveProxy: number;
  freshnessSensitivityMinutes: number;
  drawdownEvidence: StrategyBenchmarkDrawdownEvidence;
  persistenceEvidence: StrategyBenchmarkPersistenceEvidence;
  promotionGate: StrategyBenchmarkPromotionGate;
  recommendation: "promote" | "watch" | "reject" | "baseline";
  reason: string;
};

export type StrategyBenchmarkReport = {
  generatedAt: string;
  league: string;
  realm: string;
  benchmarkBaseline: StrategyType;
  graphCaps?: {
    maxEdges?: number;
    maxOutgoing?: number;
  };
  totalCandidates: number;
  promotedCandidates: number;
  families: StrategyBenchmarkFamily[];
  notes: string[];
};

export type StrategyBenchmarkBuildOptions = ScanOptions & {
  backtest?: BacktestResult | null;
  backtestEvidenceSource?: string;
  minimumPersistenceWindows?: number;
};

const EXPERIMENTAL_PROMOTION_GATE = {
  minimumBaselineMedianRatio: 0.85,
  minimumAverageLiquidityScore: 60,
  minimumAverageFillProbability: 0.55,
  maximumHighRiskShare: 0.35,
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

function persistenceWindowTarget(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return 2;
  }
  return Math.max(1, Math.floor(value));
}

function promotionGateFor(strategies: Strategy[], baselineMedian: number): StrategyBenchmarkPromotionGate {
  const netRois = strategies.map((strategy) => strategy.netRoi);
  const medianRoi = median(netRois);
  const liquidity = average(strategies.map((strategy) => strategy.liquidityScore));
  const fill = average(strategies.map((strategy) => strategy.fillProbabilityEstimate));
  const highRiskShare = strategies.length
    ? strategies.filter((strategy) => strategy.riskLevel === "high").length / strategies.length
    : 1;
  const minimumMedianNetRoi = baselineMedian * EXPERIMENTAL_PROMOTION_GATE.minimumBaselineMedianRatio;
  const medianRoiPass = baselineMedian > 0 && medianRoi >= minimumMedianNetRoi;
  const liquidityPass = liquidity >= EXPERIMENTAL_PROMOTION_GATE.minimumAverageLiquidityScore;
  const fillPass = fill >= EXPERIMENTAL_PROMOTION_GATE.minimumAverageFillProbability;
  const highRiskPass = highRiskShare <= EXPERIMENTAL_PROMOTION_GATE.maximumHighRiskShare;
  const failures = [
    ...(medianRoiPass ? [] : ["median ROI below triangular gate"]),
    ...(liquidityPass ? [] : ["average liquidity below gate"]),
    ...(fillPass ? [] : ["average fill probability below gate"]),
    ...(highRiskPass ? [] : ["high-risk share above gate"]),
  ];

  return {
    baselineMedianNetRoi: round(baselineMedian),
    minimumMedianNetRoi: round(minimumMedianNetRoi),
    medianNetRoiRatio: baselineMedian > 0 ? round(medianRoi / baselineMedian) : 0,
    minimumAverageLiquidityScore: EXPERIMENTAL_PROMOTION_GATE.minimumAverageLiquidityScore,
    minimumAverageFillProbability: EXPERIMENTAL_PROMOTION_GATE.minimumAverageFillProbability,
    maximumHighRiskShare: EXPERIMENTAL_PROMOTION_GATE.maximumHighRiskShare,
    medianRoiPass,
    liquidityPass,
    fillPass,
    highRiskPass,
    failures,
  };
}

function drawdownForTrades(trades: BacktestTrade[], capitalEx: number): number {
  let equity = capitalEx;
  let peak = capitalEx;
  let maxDrawdown = 0;
  for (const trade of trades) {
    equity += trade.netProfitEx;
    peak = Math.max(peak, equity);
    if (peak > 0) {
      maxDrawdown = Math.max(maxDrawdown, (peak - equity) / peak);
    }
  }
  return round(maxDrawdown);
}

function drawdownEvidenceFor(
  type: StrategyType,
  backtest: BacktestResult | null | undefined,
  evidenceSource: string | undefined,
): StrategyBenchmarkDrawdownEvidence {
  if (backtest) {
    const typeTrades = backtest.trades.filter((trade) => trade.type === type);
    const typeStats = backtest.byType[type];
    if (typeTrades.length === 0) {
      return {
        status: "no_backtest_trades",
        maxDrawdown: null,
        tradeCount: 0,
        winRate: null,
        netRoi: null,
        from: backtest.from,
        to: backtest.to,
        evidenceSource: evidenceSource ?? "provided_backtest",
        reason: `Backtest ${backtest.from} -> ${backtest.to} included no ${type} trades, so family drawdown remains unproven.`,
      };
    }
    const maxDrawdown = drawdownForTrades(typeTrades, backtest.capitalEx);
    return {
      status: "backtested",
      maxDrawdown,
      tradeCount: typeTrades.length,
      winRate: round(typeStats.winRate),
      netRoi: round(typeStats.netRoi),
      from: backtest.from,
      to: backtest.to,
      evidenceSource: evidenceSource ?? "provided_backtest",
      reason: `Backtested ${typeTrades.length} ${type} trade(s) over ${backtest.from} -> ${backtest.to}; family max drawdown ${round(maxDrawdown * 100)}%, win rate ${round(typeStats.winRate * 100)}%.`,
    };
  }

  if (STRATEGY_FAMILY_META[type].label === "baseline") {
    return {
      status: "not_required",
      maxDrawdown: null,
      tradeCount: 0,
      winRate: null,
      netRoi: null,
      from: null,
      to: null,
      evidenceSource: null,
      reason: "Baseline families are admitted by normal scan filters; run the backtest command when drawdown evidence is needed.",
    };
  }
  return {
    status: "required_not_run",
    maxDrawdown: null,
    tradeCount: 0,
    winRate: null,
    netRoi: null,
    from: null,
    to: null,
    evidenceSource: null,
    reason: "No family-level backtest evidence is attached to this benchmark, so experimental promotion is capped at watch.",
  };
}

function persistenceEvidenceFor(
  type: StrategyType,
  backtest: BacktestResult | null | undefined,
  evidenceSource: string | undefined,
  requiredWindows: number,
): StrategyBenchmarkPersistenceEvidence {
  if (!backtest) {
    if (STRATEGY_FAMILY_META[type].label === "baseline") {
      return {
        status: "not_required",
        observedWindows: 0,
        requiredWindows,
        tradeCount: 0,
        from: null,
        to: null,
        evidenceSource: null,
        reason: "Baseline families are admitted by normal scan filters; persistence evidence is mainly required before experimental promotion.",
      };
    }
    return {
      status: "required_not_run",
      observedWindows: 0,
      requiredWindows,
      tradeCount: 0,
      from: null,
      to: null,
      evidenceSource: null,
      reason: "No persistence-window evidence is attached to this benchmark, so experimental promotion remains blocked.",
    };
  }

  const typeTrades = backtest.trades.filter((trade) => trade.type === type);
  if (typeTrades.length === 0) {
    return {
      status: "no_backtest_trades",
      observedWindows: 0,
      requiredWindows,
      tradeCount: 0,
      from: backtest.from,
      to: backtest.to,
      evidenceSource: evidenceSource ?? "provided_backtest",
      reason: `Backtest ${backtest.from} -> ${backtest.to} included no ${type} trades, so persistence remains unproven.`,
    };
  }

  const observedWindows = new Set(typeTrades.map((trade) => trade.openedAt)).size;
  const status = observedWindows >= requiredWindows ? "persistent" : "insufficient_windows";
  return {
    status,
    observedWindows,
    requiredWindows,
    tradeCount: typeTrades.length,
    from: backtest.from,
    to: backtest.to,
    evidenceSource: evidenceSource ?? "provided_backtest",
    reason: `Observed ${typeTrades.length} ${type} trade(s) across ${observedWindows}/${requiredWindows} required backtest window(s) over ${backtest.from} -> ${backtest.to}.`,
  };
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

function routeSizingProfileFor(
  strategies: Strategy[],
  evaluatedSizeCountMedian: number,
  selectedSizeMedianEx: number,
  sizingNetRoiMin: number,
  sizingNetRoiMax: number,
): string {
  if (strategies.length === 0) {
    return "No capital sizing evidence because no candidates survived filters.";
  }
  const sizedStrategies = strategies.filter((strategy) => strategy.routeEvaluatedSizeCount !== undefined);
  if (sizedStrategies.length === 0) {
    return "No graph route capital sizing evidence is attached to this family.";
  }
  return `capital-aware sizing: median ${round(evaluatedSizeCountMedian)} candidate sizes, median selected size ${round(selectedSizeMedianEx)} Ex, sampled net ROI range ${round(sizingNetRoiMin * 100)}% to ${round(sizingNetRoiMax * 100)}%.`;
}

function sourceDisagreementProfileFor(strategies: Strategy[], averageSourceDisagreement: number): string {
  if (strategies.length === 0) {
    return "No source-disagreement evidence because no candidates survived filters.";
  }
  const profile = averageSourceDisagreement >= 0.12 ? "elevated" : averageSourceDisagreement >= 0.05 ? "moderate" : "low";
  return `${profile} source disagreement: average proxy ${round(averageSourceDisagreement * 100)}% across surviving candidates.`;
}

function spreadPersistenceProfileFor(strategies: Strategy[], averageSpreadPersistence: number): string {
  if (strategies.length === 0) {
    return "No spread-persistence evidence because no candidates survived filters.";
  }
  const profile = averageSpreadPersistence >= 0.65 ? "durable" : averageSpreadPersistence >= 0.45 ? "moderate" : "fragile";
  return `${profile} spread persistence: average proxy ${round(averageSpreadPersistence * 100)}% across surviving candidates.`;
}

function recommendationFor(
  type: StrategyType,
  strategies: Strategy[],
  gate: StrategyBenchmarkPromotionGate,
  drawdownEvidence: StrategyBenchmarkDrawdownEvidence,
  persistenceEvidence: StrategyBenchmarkPersistenceEvidence,
): Pick<StrategyBenchmarkFamily, "recommendation" | "reason"> {
  if (STRATEGY_FAMILY_META[type].label === "baseline") {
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

  if (gate.failures.length === 0) {
    if (drawdownEvidence.status !== "backtested") {
      return {
        recommendation: "watch",
        reason: "Candidate quality clears the promotion gate, but family backtest drawdown coverage is still missing.",
      };
    }
    return {
      recommendation: "watch",
      reason: persistenceEvidence.status === "persistent"
        ? "Candidate quality clears the promotion gate and has fixture drawdown plus persistence coverage; keep under watch until live fill evidence confirms promotion."
        : "Candidate quality clears the promotion gate and has backtest coverage, but persistence-window evidence is still insufficient.",
    };
  }
  return {
    recommendation: "reject",
    reason: `Failed promotion gate: ${gate.failures.join("; ")}.`,
  };
}

function summarizeFamily(
  type: StrategyType,
  strategies: Strategy[],
  baselineMedian: number,
  backtest: BacktestResult | null | undefined,
  backtestEvidenceSource: string | undefined,
  minimumPersistenceWindows: number,
): StrategyBenchmarkFamily {
  const meta = STRATEGY_FAMILY_META[type];
  const netRois = strategies.map((strategy) => strategy.netRoi);
  const highRiskCount = strategies.filter((strategy) => strategy.riskLevel === "high").length;
  const averageFillProbability = average(strategies.map((strategy) => strategy.fillProbabilityEstimate));
  const averageLiquidityScore = average(strategies.map((strategy) => strategy.liquidityScore));
  const averageSourceDisagreement = average(strategies.map((strategy) => strategy.sourceDisagreement));
  const averageSpreadPersistence = average(strategies.map((strategy) => strategy.spreadPersistence));
  const falsePositiveProxy = strategies.length ? highRiskCount / strategies.length : 0;
  const volumeMinMedianEx = median(strategies.map((strategy) => strategy.volumeMinEx));
  const maxRecommendedSizeMedianEx = median(strategies.map((strategy) => strategy.maxRecommendedSizeEx));
  const routeEvaluatedSizeCounts = strategies
    .map((strategy) => strategy.routeEvaluatedSizeCount)
    .filter((value): value is number => value !== undefined);
  const routeSelectedSizes = strategies
    .map((strategy) => strategy.routeSelectedSizeEx)
    .filter((value): value is number => value !== undefined);
  const routeSizingMins = strategies
    .map((strategy) => strategy.routeSizingNetRoiMin)
    .filter((value): value is number => value !== undefined);
  const routeSizingMaxes = strategies
    .map((strategy) => strategy.routeSizingNetRoiMax)
    .filter((value): value is number => value !== undefined);
  const routeEvaluatedSizeCountMedian = median(routeEvaluatedSizeCounts);
  const routeSelectedSizeMedianEx = median(routeSelectedSizes);
  const routeSizingNetRoiMin = routeSizingMins.length ? Math.min(...routeSizingMins) : 0;
  const routeSizingNetRoiMax = routeSizingMaxes.length ? Math.max(...routeSizingMaxes) : 0;
  const promotionGate = promotionGateFor(strategies, baselineMedian);
  const drawdownEvidence = drawdownEvidenceFor(type, backtest, backtestEvidenceSource);
  const persistenceEvidence = persistenceEvidenceFor(type, backtest, backtestEvidenceSource, minimumPersistenceWindows);
  const recommendation = recommendationFor(type, strategies, promotionGate, drawdownEvidence, persistenceEvidence);
  return {
    type,
    label: meta.label,
    hypothesis: meta.hypothesis,
    expectedEdge: meta.expectedEdge,
    benchmarkBaseline: meta.benchmarkBaseline,
    candidateCount: strategies.length,
    promotedCount: recommendation.recommendation === "baseline" || recommendation.recommendation === "promote" ? strategies.length : 0,
    rejectedCount: recommendation.recommendation === "reject" ? strategies.length : 0,
    netRoiMin: round(netRois.length ? Math.min(...netRois) : 0),
    netRoiMedian: round(median(netRois)),
    netRoiMax: round(netRois.length ? Math.max(...netRois) : 0),
    averageNetRoi: round(average(netRois)),
    averageTotalWearEx: round(average(strategies.map((strategy) => strategy.wear.totalWearEx))),
    averageSourceDisagreement: round(averageSourceDisagreement),
    averageSpreadPersistence: round(averageSpreadPersistence),
    averageFillProbability: round(averageFillProbability),
    averageLiquidityScore: round(averageLiquidityScore),
    averagePredictionScore: round(average(strategies.map((strategy) => strategy.predictionScore))),
    volumeMinMedianEx: round(volumeMinMedianEx),
    maxRecommendedSizeMedianEx: round(maxRecommendedSizeMedianEx),
    routeEvaluatedSizeCountMedian: round(routeEvaluatedSizeCountMedian),
    routeSelectedSizeMedianEx: round(routeSelectedSizeMedianEx),
    routeSizingNetRoiMin: round(routeSizingNetRoiMin),
    routeSizingNetRoiMax: round(routeSizingNetRoiMax),
    routeSizingProfile: routeSizingProfileFor(
      strategies,
      routeEvaluatedSizeCountMedian,
      routeSelectedSizeMedianEx,
      routeSizingNetRoiMin,
      routeSizingNetRoiMax,
    ),
    sourceDisagreementProfile: sourceDisagreementProfileFor(strategies, averageSourceDisagreement),
    spreadPersistenceProfile: spreadPersistenceProfileFor(strategies, averageSpreadPersistence),
    liquidityProfile: liquidityProfileFor(strategies, averageLiquidityScore, volumeMinMedianEx),
    fillRiskProfile: fillRiskProfileFor(strategies, averageFillProbability, falsePositiveProxy),
    highRiskCount,
    falsePositiveProxy: round(falsePositiveProxy),
    freshnessSensitivityMinutes: strategies.length ? Math.max(...strategies.map((strategy) => strategy.freshnessMinutes)) : 0,
    drawdownEvidence,
    persistenceEvidence,
    promotionGate,
    recommendation: recommendation.recommendation,
    reason: recommendation.reason,
  };
}

export function buildStrategyBenchmarkReport(state: MarketState, options: StrategyBenchmarkBuildOptions = {}): StrategyBenchmarkReport {
  const candidateOptions = {
    ...options,
    top: options.top ?? 250,
    minRoi: options.minRoi ?? 0.02,
    minLiquidity: options.minLiquidity ?? 10,
  };
  const candidates = scanStrategies(state, candidateOptions);
  const report = buildStrategyBenchmarkReportFromStrategies(state, candidates, options);
  const graphCaps = {
    maxEdges: candidateOptions.graphMaxEdges,
    maxOutgoing: candidateOptions.graphMaxOutgoing,
  };
  if (graphCaps.maxEdges === undefined && graphCaps.maxOutgoing === undefined) {
    return report;
  }
  return {
    ...report,
    graphCaps,
    notes: [
      ...report.notes,
      `Route graph caps: maxEdges ${graphCaps.maxEdges ?? "default"}, maxOutgoing ${graphCaps.maxOutgoing ?? "default"}.`,
    ],
  };
}

export function buildStrategyBenchmarkReportFromStrategies(
  state: MarketState,
  candidates: Strategy[],
  options: Pick<StrategyBenchmarkBuildOptions, "backtest" | "backtestEvidenceSource" | "minimumPersistenceWindows"> = {},
): StrategyBenchmarkReport {
  const triangular = candidates.filter((strategy) => strategy.type === "triangular");
  const baselineMedian = median(triangular.map((strategy) => strategy.netRoi));
  const minimumPersistenceWindows = persistenceWindowTarget(options.minimumPersistenceWindows);
  const families = STRATEGY_TYPES.map((type) =>
    summarizeFamily(
      type,
      candidates.filter((strategy) => strategy.type === type),
      baselineMedian,
      options.backtest,
      options.backtestEvidenceSource,
      minimumPersistenceWindows,
    ),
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
      options.backtest
        ? `Backtest evidence attached from ${options.backtestEvidenceSource ?? "provided_backtest"} covering ${options.backtest.from} -> ${options.backtest.to}.`
        : "No backtest evidence was attached to this benchmark run.",
      `Persistence evidence requires at least ${minimumPersistenceWindows} observed backtest window(s) per family.`,
    ],
  };
}
