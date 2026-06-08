import { round } from "@/lib/market/currencyUnits";
import { calculateWear } from "@/lib/market/wear";
import { scorePrediction } from "@/lib/prediction/score";
import type { ExchangeRateEdge, MarketState, ScanOptions, Strategy } from "@/lib/types";

function edgeKey(edge: ExchangeRateEdge): string {
  return `${edge.fromAssetId}->${edge.toAssetId}`;
}

function makeCycleId(edges: ExchangeRateEdge[]): string {
  return edges.map((edge) => edge.fromAssetId).sort().join("-");
}

function cycleToStrategy(state: MarketState, edges: ExchangeRateEdge[], type: "triangular" | "multi_hop", options: ScanOptions): Strategy | null {
  const product = edges.reduce((value, edge) => value * edge.rate, 1);
  const grossRoi = product - 1;
  if (grossRoi <= 0) {
    return null;
  }
  const volumeCap = Math.min(...edges.map((edge) => edge.volumeEx ?? 100));
  const capitalRequiredEx = Math.max(5, Math.min(100, volumeCap * 0.04));
  const liquidityScore = Math.round(Math.min(...edges.map((edge) => edge.confidence * 100)));
  const freshness = Math.max(...edges.map((edge) => Math.max(0, Math.round((Date.parse(state.refreshedAt) - Date.parse(edge.capturedAt)) / 60_000))));
  const wear = calculateWear({
    capitalEx: capitalRequiredEx,
    tradeValueEx: capitalRequiredEx * edges.length,
    steps: edges.length + 1,
    freshnessMinutes: freshness,
    sourceDisagreement: 0.02,
    volatility: 0.08,
    liquidityScore,
    riskMultiplier: 0.25,
  });
  const grossProfitEx = capitalRequiredEx * grossRoi;
  const netProfitEx = grossProfitEx - wear.totalWearEx;
  const netRoi = netProfitEx / capitalRequiredEx;
  if (netRoi < (options.minRoi ?? 0.05) || liquidityScore < (options.minLiquidity ?? 15)) {
    return null;
  }
  const prediction = scorePrediction({
    netRoi,
    liquidityScore,
    sourceDisagreement: 0.04,
    freshnessMinutes: freshness,
    momentum: 0.02,
    volatility: 0.08,
    spreadPersistence: 0.58,
  });
  const route = [...edges.map((edge) => edge.fromAssetName), edges[edges.length - 1].toAssetName].join(" -> ");

  return {
    id: `${type}-${makeCycleId(edges)}`.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    type,
    title: route,
    league: state.league,
    realm: state.realm,
    generatedAt: state.refreshedAt,
    freshnessMinutes: freshness,
    steps: edges.map((edge) => ({
      action: "convert",
      assetName: `${edge.fromAssetName} -> ${edge.toAssetName}`,
      quantity: 1,
      priceEx: edge.fromPriceEx,
      notes: `Manual conversion only. Estimated route rate ${edge.rate.toFixed(5)} from ${edge.sourceId}.`,
    })),
    capitalRequiredEx: round(capitalRequiredEx),
    grossProfitEx: round(grossProfitEx),
    grossRoi: round(grossRoi),
    wear,
    netProfitEx: round(netProfitEx),
    netRoi: round(netRoi),
    expectedNetRoiNext1h: prediction.expectedNetRoiNext1h,
    maxRecommendedSizeEx: round(Math.min(capitalRequiredEx, volumeCap * 0.05)),
    liquidityScore,
    predictionScore: prediction.predictionScore,
    fillProbabilityEstimate: prediction.fillProbabilityEstimate,
    riskLevel: prediction.predictionScore >= 70 ? "medium" : "high",
    riskReasons: ["Multi-leg routes can disappear between manual checks.", ...prediction.riskReasons],
    predictionExplanation: prediction.explanation,
    sourceRefs: edges.map((edge) => ({
      sourceId: edge.sourceId,
      assetId: edge.fromAssetId,
      assetName: edge.fromAssetName,
      capturedAt: edge.capturedAt,
      priceField: "SnapshotPairs.RelativePrice",
      priceEx: edge.fromPriceEx,
    })),
    manualExecution: [
      "Verify every leg in order before committing capital.",
      "Run one smallest-size conversion loop first.",
      "Abort if any leg has insufficient stock or visible rate moved lower.",
    ],
    rejectConditions: [
      "Any route leg is missing current visible liquidity.",
      "Net ROI is below fees and wear.",
      "The route requires automated clicking or order placement.",
    ],
  };
}

export function scanTriangularAndMultiHop(state: MarketState, options: ScanOptions = {}): Strategy[] {
  const usableEdges = [...state.exchangeEdges]
    .filter((edge) => edge.rate > 0 && edge.confidence >= 0.25)
    .sort((a, b) => (b.volumeEx ?? 0) - (a.volumeEx ?? 0))
    .slice(0, 180);
  const adjacency = new Map<string, ExchangeRateEdge[]>();
  for (const edge of usableEdges) {
    const edges = adjacency.get(edge.fromAssetId) ?? [];
    if (!edges.some((existing) => edgeKey(existing) === edgeKey(edge))) {
      adjacency.set(edge.fromAssetId, [...edges, edge].sort((a, b) => (b.volumeEx ?? 0) - (a.volumeEx ?? 0)).slice(0, 8));
    }
  }

  const seen = new Set<string>();
  const strategies: Strategy[] = [];

  for (const first of usableEdges) {
    for (const second of adjacency.get(first.toAssetId) ?? []) {
      for (const third of adjacency.get(second.toAssetId) ?? []) {
        if (third.toAssetId !== first.fromAssetId) {
          continue;
        }
        const key = makeCycleId([first, second, third]);
        if (seen.has(key)) {
          continue;
        }
        seen.add(key);
        const strategy = cycleToStrategy(state, [first, second, third], "triangular", options);
        if (strategy) {
          strategies.push(strategy);
        }
      }
    }
  }

  for (const first of usableEdges.slice(0, 60)) {
    for (const second of adjacency.get(first.toAssetId) ?? []) {
      for (const third of adjacency.get(second.toAssetId) ?? []) {
        for (const fourth of adjacency.get(third.toAssetId) ?? []) {
          if (fourth.toAssetId !== first.fromAssetId) {
            continue;
          }
          const key = `multi:${makeCycleId([first, second, third, fourth])}`;
          if (seen.has(key)) {
            continue;
          }
          seen.add(key);
          const strategy = cycleToStrategy(state, [first, second, third, fourth], "multi_hop", options);
          if (strategy) {
            strategies.push(strategy);
          }
        }
      }
    }
  }

  return strategies;
}
