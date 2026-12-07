import { round } from "@/lib/market/currencyUnits";
import { calculateWear } from "@/lib/market/wear";
import { computePriceFeatures } from "@/lib/prediction/features";
import { scorePrediction } from "@/lib/prediction/score";
import type { ExchangeRateEdge, MarketState, ScanOptions, Strategy } from "@/lib/types";
import { strategyFamilyLabel } from "@/lib/strategies/familyMeta";
import { buildExchangeGraph, buildReferencePriceMap, DEFAULT_EXCHANGE_GRAPH_OPTIONS } from "@/lib/strategies/graph/buildExchangeGraph";
import { cycleKey, findSimpleCycles } from "@/lib/strategies/graph/cycleSearch";
import { buildRouteExecutionPlan, type RouteExecutionPlan } from "@/lib/strategies/graph/executionPlan";
import { routeFreshnessMinutes, routeLiquidityScore, routeProduct, routeTitle, routeVolumeCap } from "@/lib/strategies/graph/routePricing";

type GraphRouteType = "triangular" | "quadrilateral" | "multi_hop";

function assetIconLookup(state: MarketState): Map<string, string> {
  const entries = state.snapshots.flatMap((snapshot) => {
    if (!snapshot.iconUrl) {
      return [];
    }
    return [
      [snapshot.assetId, snapshot.iconUrl] as const,
      [snapshot.assetName.toLowerCase(), snapshot.iconUrl] as const,
    ];
  });
  return new Map(entries);
}

function assetIconUrl(icons: Map<string, string>, assetId: string, assetName: string): string | undefined {
  return icons.get(assetId) ?? icons.get(assetName.toLowerCase());
}

function edgeWithIcons(edge: ExchangeRateEdge, icons: Map<string, string>): ExchangeRateEdge {
  return {
    ...edge,
    fromIconUrl: edge.fromIconUrl ?? assetIconUrl(icons, edge.fromAssetId, edge.fromAssetName),
    toIconUrl: edge.toIconUrl ?? assetIconUrl(icons, edge.toAssetId, edge.toAssetName),
  };
}

function routeTypeRiskReason(type: GraphRouteType): string {
  if (type === "triangular") {
    return "Triangle baseline routes can decay between source snapshots and manual checks.";
  }
  if (type === "quadrilateral") {
    return "Quadrilateral routes compound four manual fills and should be tested at minimum size first.";
  }
  return "Experimental multi-hop routes require separate benchmark review before scaling.";
}

function routeStartPriceEx(edge: ExchangeRateEdge): number {
  return Number.isFinite(edge.fromPriceEx) && edge.fromPriceEx && edge.fromPriceEx > 0 ? edge.fromPriceEx : 1;
}

function routeSourceDisagreement(edges: ExchangeRateEdge[]): number {
  if (edges.length === 0) {
    return 0;
  }
  const sourceCount = new Set(edges.map((edge) => edge.sourceId)).size;
  const minConfidence = Math.min(...edges.map((edge) => Number.isFinite(edge.confidence) ? edge.confidence : 0));
  const confidencePenalty = Math.max(0, 1 - Math.max(0, Math.min(1, minConfidence))) * 0.1;
  const multiSourcePenalty = Math.max(0, sourceCount - 1) * 0.03;
  return round(Math.min(0.5, confidencePenalty + multiSourcePenalty));
}

function routeSpreadPersistence(edges: ExchangeRateEdge[], sourceDisagreement: number): number {
  if (edges.length === 0) {
    return 0.5;
  }
  const minConfidence = Math.min(...edges.map((edge) => Number.isFinite(edge.confidence) ? edge.confidence : 0));
  const boundedConfidence = Math.max(0, Math.min(1, minConfidence));
  const sourceQuality = Math.max(0, 1 - Math.max(0, Math.min(1, sourceDisagreement)));
  const legComplexityPenalty = Math.max(0, edges.length - 3) * 0.04;
  return round(Math.max(0.2, Math.min(0.85, 0.26 + boundedConfidence * 0.32 + sourceQuality * 0.1 - legComplexityPenalty)));
}

type LazyVolatilityLookup = {
  get(key: string): number | undefined;
};

function assetVolatilityLookup(state: MarketState): LazyVolatilityLookup {
  const byKey = new Map<string, MarketState["snapshots"][number][]>();
  for (const snapshot of state.snapshots) {
    const idKey = `id:${snapshot.assetId}`;
    const nameKey = `name:${snapshot.assetName.toLowerCase()}`;
    const idList = byKey.get(idKey);
    if (idList) idList.push(snapshot);
    else byKey.set(idKey, [snapshot]);
    const nameList = byKey.get(nameKey);
    if (nameList) nameList.push(snapshot);
    else byKey.set(nameKey, [snapshot]);
  }
  const cache = new Map<string, number | undefined>();
  return {
    get(key: string): number | undefined {
      if (cache.has(key)) {
        return cache.get(key);
      }
      const list = byKey.get(key);
      if (!list) {
        cache.set(key, undefined);
        return undefined;
      }
      let best: number | undefined;
      for (const snapshot of list) {
        const volatility = computePriceFeatures(snapshot).volatility;
        if (!Number.isFinite(volatility)) continue;
        best = best === undefined ? volatility : Math.max(best, volatility);
      }
      cache.set(key, best);
      return best;
    },
  };
}

function routeVolatility(lookup: LazyVolatilityLookup, edges: ExchangeRateEdge[]): number {
  let maxVol: number | undefined;
  for (const edge of edges) {
    const candidates = [
      lookup.get(`id:${edge.fromAssetId}`),
      lookup.get(`name:${edge.fromAssetName.toLowerCase()}`),
      lookup.get(`id:${edge.toAssetId}`),
      lookup.get(`name:${edge.toAssetName.toLowerCase()}`),
    ];
    for (const v of candidates) {
      if (v !== undefined) {
        maxVol = maxVol === undefined ? v : Math.max(maxVol, v);
      }
    }
  }
  return maxVol ?? 0.08;
}

type RouteSizeEvaluation = {
  candidateCapitalEx: number;
  execution: RouteExecutionPlan;
  capitalRequiredEx: number;
  maxRecommendedSizeEx: number;
  grossRoi: number;
  grossProfitEx: number;
  wear: ReturnType<typeof calculateWear>;
  netProfitEx: number;
  netRoi: number;
};

function routeMaxRecommendedSizeEx(volumeCap: number): number {
  if (volumeCap <= 0) {
    return 0;
  }
  return Math.max(5, Math.min(100, volumeCap * 0.05));
}

function routeCandidateCapitalSizes(edges: ExchangeRateEdge[], volumeCap: number): number[] {
  const maxSize = routeMaxRecommendedSizeEx(volumeCap);
  const startPrice = routeStartPriceEx(edges[0]);
  const baseCandidates = [5, 10, 25, 50, 100, maxSize];
  const dustOptimized: number[] = [];
  if (edges[0] && edges[0].rate > 0 && startPrice > 0) {
    // Include integer multiples of 1 / rate so leg-1 output lands close to exact integers,
    // staying at or above the 5 Ex minimum viable trade size.
    const unitLeg1Qty = 1 / edges[0].rate;
    for (const targetOut of [1, 2, 3, 5, 8, 12, 20]) {
      const qty = Math.ceil(targetOut * unitLeg1Qty);
      const capEx = qty * startPrice;
      if (Number.isFinite(capEx) && capEx >= 5 && capEx <= maxSize) {
        dustOptimized.push(capEx);
      }
    }
  }
  return [...new Set([...baseCandidates, ...dustOptimized]
    .map((candidate) => round(Math.min(maxSize, candidate)))
    .filter((candidate) => Number.isFinite(candidate) && candidate > 0))]
    .sort((a, b) => a - b);
}

function evaluateRouteSize(
  edges: ExchangeRateEdge[],
  candidateCapitalEx: number,
  volumeCap: number,
  freshness: number,
  liquidityScore: number,
  sourceDisagreement: number,
  volatility: number,
): RouteSizeEvaluation | null {
  const execution = buildRouteExecutionPlan(edges, { capitalEx: candidateCapitalEx });
  if (!execution.feasible) {
    return null;
  }
  const capitalRequiredEx = execution.startingQuantity * routeStartPriceEx(edges[0]);
  if (capitalRequiredEx > volumeCap) {
    return null;
  }
  const maxRecommendedSizeEx = Math.min(volumeCap, Math.max(capitalRequiredEx, routeMaxRecommendedSizeEx(volumeCap)));
  const grossRoi = execution.realizedProduct - 1;
  if (grossRoi <= 0) {
    return null;
  }
  const wear = calculateWear({
    capitalEx: capitalRequiredEx,
    tradeValueEx: capitalRequiredEx * edges.length,
    steps: edges.length + 1,
    freshnessMinutes: freshness,
    sourceDisagreement,
    volatility,
    liquidityScore,
    riskMultiplier: 0.25,
  });
  const grossProfitEx = capitalRequiredEx * grossRoi;
  // grossRoi = execution.realizedProduct - 1 already reflects Math.floor() integer dust on every leg;
  // do not subtract execution.roundingLossEx a second time.
  const netProfitEx = grossProfitEx - wear.totalWearEx;
  const netRoi = netProfitEx / capitalRequiredEx;

  return {
    candidateCapitalEx,
    execution,
    capitalRequiredEx,
    maxRecommendedSizeEx,
    grossRoi,
    grossProfitEx,
    wear,
    netProfitEx,
    netRoi,
  };
}

function bestRouteSizeEvaluation(evaluations: RouteSizeEvaluation[]): RouteSizeEvaluation {
  const peakRoi = Math.max(...evaluations.map((evaluation) => evaluation.netRoi));
  const nearPeakTolerance = 0.01;
  const candidates = evaluations.filter((evaluation) => evaluation.netRoi >= peakRoi - nearPeakTolerance);
  return candidates.reduce((best, current) => {
    if (current.netProfitEx > best.netProfitEx) {
      return current;
    }
    if (current.netProfitEx === best.netProfitEx && current.netRoi > best.netRoi) {
      return current;
    }
    return best;
  });
}

function cycleToStrategy(state: MarketState, edges: ExchangeRateEdge[], type: GraphRouteType, options: ScanOptions, icons: Map<string, string>, volatilities: LazyVolatilityLookup): Strategy | null {
  const enrichedEdges = edges.map((edge) => edgeWithIcons(edge, icons));
  const product = routeProduct(enrichedEdges);
  const idealGrossRoi = product - 1;
  if (idealGrossRoi <= 0) {
    return null;
  }
  const volumeCap = routeVolumeCap(enrichedEdges);
  const liquidityScore = routeLiquidityScore(enrichedEdges);
  const freshness = routeFreshnessMinutes(state, enrichedEdges);
  const sourceDisagreement = routeSourceDisagreement(enrichedEdges);
  const spreadPersistence = routeSpreadPersistence(enrichedEdges, sourceDisagreement);
  const volatility = routeVolatility(volatilities, enrichedEdges);
  const sizeEvaluations = routeCandidateCapitalSizes(enrichedEdges, volumeCap)
    .map((candidate) => evaluateRouteSize(enrichedEdges, candidate, volumeCap, freshness, liquidityScore, sourceDisagreement, volatility))
    .filter((evaluation): evaluation is RouteSizeEvaluation => evaluation !== null);
  if (!sizeEvaluations.length) {
    return null;
  }
  const selectedSize = bestRouteSizeEvaluation(sizeEvaluations);
  const sizingNetRoiMin = Math.min(...sizeEvaluations.map((evaluation) => evaluation.netRoi));
  const sizingNetRoiMax = Math.max(...sizeEvaluations.map((evaluation) => evaluation.netRoi));
  const {
    execution,
    capitalRequiredEx,
    maxRecommendedSizeEx,
    grossRoi,
    grossProfitEx,
    wear,
    netProfitEx,
    netRoi,
  } = selectedSize;
  const routeRoundingRoiDrag = Math.max(0, idealGrossRoi - grossRoi);
  if (
    netRoi < (options.minRoi ?? 0.05)
    || liquidityScore < (options.minLiquidity ?? 15)
    || spreadPersistence < (options.minSpreadPersistence ?? 0)
    || sourceDisagreement > (options.maxSourceDisagreement ?? 1)
  ) {
    return null;
  }
  const prediction = scorePrediction({
    netRoi,
    liquidityScore,
    sourceDisagreement,
    freshnessMinutes: freshness,
    momentum: 0.02,
    volatility,
    spreadPersistence,
  });
  const roundingRiskReasons = execution.roundingLossEx > 0
    ? [`Integer lot sizing leaves about ${round(execution.roundingLossEx)} Ex of route dust.`]
    : [];
  const realizedRoiRiskReasons = idealGrossRoi > grossRoi
    ? [`Integer lot sizing reduces ideal route ROI from ${round(idealGrossRoi * 100)}% to ${round(grossRoi * 100)}%.`]
    : [];
  const sizingRiskReasons = sizeEvaluations.length > 1
    ? [`Capital sizing selected ${round(capitalRequiredEx)} Ex from ${sizeEvaluations.length} candidate sizes; sampled net ROI range ${round(sizingNetRoiMin * 100)}% to ${round(sizingNetRoiMax * 100)}%.`]
    : [];
  const sourceRiskReasons = sourceDisagreement > 0
    ? [`Route source disagreement proxy is ${round(sourceDisagreement * 100)}%; wear and prediction score include this source-quality penalty.`]
    : [];
  const persistenceRiskReasons = spreadPersistence < 0.5
    ? [`Route spread persistence proxy is ${round(spreadPersistence * 100)}%; require the same cycle to persist before increasing size.`]
    : [];
  const manualExecution = [
    ...execution.manualExecution,
    `Expected net profit is ${round(netProfitEx)} Ex using realized integer output after total wear ${round(wear.totalWearEx)} Ex, rounding loss ${round(execution.roundingLossEx)} Ex, and total gold cost ${wear.goldCost}.`,
    `Source disagreement proxy is ${round(sourceDisagreement * 100)}%; abort if a visible leg source or confidence looks worse than this scan.`,
    `Spread persistence proxy is ${round(spreadPersistence * 100)}%; abort if the same cycle is absent on refresh.`,
    `Capital sizing selected ${round(capitalRequiredEx)} Ex from ${sizeEvaluations.length} candidate size(s); sampled net ROI range ${round(sizingNetRoiMin * 100)}% to ${round(sizingNetRoiMax * 100)}%.`,
    `Abort if any leg would produce less than the expected integer output or visible net ROI falls below ${round((options.minRoi ?? 0.05) * 100)}%.`,
  ];

  return {
    id: `${type}-${cycleKey(enrichedEdges)}`.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    type,
    familyLabel: strategyFamilyLabel(type),
    title: routeTitle(edges),
    league: state.league,
    realm: state.realm,
    generatedAt: state.refreshedAt,
    freshnessMinutes: freshness,
    steps: execution.steps,
    capitalRequiredEx: round(capitalRequiredEx),
    grossProfitEx: round(grossProfitEx),
    grossRoi: round(grossRoi),
    sourceDisagreement,
    spreadPersistence,
    routeIdealGrossRoi: round(idealGrossRoi),
    routeRealizedGrossRoi: round(grossRoi),
    routeRoundingRoiDrag: round(routeRoundingRoiDrag),
    routeEvaluatedSizeCount: sizeEvaluations.length,
    routeSelectedSizeEx: round(capitalRequiredEx),
    routeSizingNetRoiMin: round(sizingNetRoiMin),
    routeSizingNetRoiMax: round(sizingNetRoiMax),
    wear,
    netProfitEx: round(netProfitEx),
    netRoi: round(netRoi),
    expectedNetRoiNext1h: prediction.expectedNetRoiNext1h,
    volumeMinEx: round(volumeCap),
    maxRecommendedSizeEx: round(maxRecommendedSizeEx),
    roundingLossEx: execution.roundingLossEx,
    liquidityScore,
    predictionScore: prediction.predictionScore,
    fillProbabilityEstimate: prediction.fillProbabilityEstimate,
    riskLevel: prediction.predictionScore >= 70 ? "medium" : "high",
    riskReasons: [routeTypeRiskReason(type), "Multi-leg routes can disappear between manual checks.", ...roundingRiskReasons, ...realizedRoiRiskReasons, ...sizingRiskReasons, ...sourceRiskReasons, ...persistenceRiskReasons, ...prediction.riskReasons],
    predictionExplanation: prediction.explanation,
    sourceRefs: enrichedEdges.map((edge) => ({
      sourceId: edge.sourceId,
      assetId: edge.fromAssetId,
      assetName: edge.fromAssetName,
      iconUrl: edge.fromIconUrl,
      capturedAt: edge.capturedAt,
      priceField: "SnapshotPairs.RelativePrice",
      priceEx: edge.fromPriceEx,
    })),
    manualExecution,
    rejectConditions: [
      ...execution.abortConditions,
      "Any route leg is missing current visible liquidity.",
      "Net ROI is below fees and wear.",
      "The route requires automated clicking or order placement.",
    ],
  };
}

export function scanTriangularAndMultiHop(state: MarketState, options: ScanOptions = {}): Strategy[] {
  const graph = buildExchangeGraph(state.exchangeEdges, {
    ...DEFAULT_EXCHANGE_GRAPH_OPTIONS,
    maxEdges: options.graphMaxEdges ?? DEFAULT_EXCHANGE_GRAPH_OPTIONS.maxEdges,
    maxOutgoing: options.graphMaxOutgoing ?? DEFAULT_EXCHANGE_GRAPH_OPTIONS.maxOutgoing,
    referencePricesByAsset: buildReferencePriceMap(state.snapshots),
  });
  const strategies: Strategy[] = [];
  const icons = assetIconLookup(state);
  const volatilities = assetVolatilityLookup(state);
  const searches: { length: number; type: GraphRouteType; seedLimit?: number; maxCycles: number; minProduct: number }[] = [
    { length: 3, type: "triangular", maxCycles: 250, minProduct: 1.005 },
    { length: 4, type: "quadrilateral", seedLimit: 120, maxCycles: 180, minProduct: 1.01 },
    { length: 5, type: "multi_hop", seedLimit: 40, maxCycles: 60, minProduct: 1.015 },
  ];

  for (const search of searches) {
    for (const cycle of findSimpleCycles(graph, search)) {
      const strategy = cycleToStrategy(state, cycle, search.type, options, icons, volatilities);
      if (strategy) {
        strategies.push(strategy);
      }
    }
  }

  return strategies;
}
