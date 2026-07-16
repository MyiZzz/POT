import { round } from "@/lib/market/currencyUnits";
import { normalizeAssetName } from "@/lib/db/marketRows";
import { liquidityScoreForSnapshot } from "@/lib/market/liquidity";
import { freshnessMinutes } from "@/lib/market/snapshots";
import { calculateWear } from "@/lib/market/wear";
import { computePriceFeatures } from "@/lib/prediction/features";
import { scorePrediction } from "@/lib/prediction/score";
import { strategyFamilyLabel } from "@/lib/strategies/familyMeta";
import type { MarketState, ScanOptions, Strategy } from "@/lib/types";

type Estimate = {
  assetId: string;
  assetName: string;
  category?: string;
  categoryAmbiguous?: boolean;
  iconUrl?: string;
  sourceId: string;
  capturedAt: string;
  priceEx: number;
  confidence: number;
  liquidityScore: number;
  priceField: string;
  volumeEx?: number;
};

function setUniqueCategory(categories: Map<string, string | null>, key: string, category: string) {
  const current = categories.get(key);
  categories.set(key, current === undefined || current === category ? category : null);
}

function resolveCategory(
  categoryByAsset: Map<string, string>,
  categoryByName: Map<string, string | null>,
  assetId: string,
  assetName: string,
  explicitCategory?: string,
): { category?: string; categoryAmbiguous?: boolean } {
  const category = explicitCategory ?? categoryByAsset.get(assetId);
  if (category) {
    return { category };
  }
  const nameCategory = categoryByName.get(normalizeAssetName(assetName));
  return {
    category: nameCategory ?? undefined,
    categoryAmbiguous: nameCategory === null,
  };
}

function estimatesFromState(state: MarketState): Estimate[] {
  const categoryByAsset = new Map<string, string>();
  const categoryByName = new Map<string, string | null>();
  const iconByAsset = new Map(state.snapshots.flatMap((snapshot) => {
    categoryByAsset.set(snapshot.assetId, snapshot.category);
    setUniqueCategory(categoryByName, normalizeAssetName(snapshot.assetName), snapshot.category);
    if (!snapshot.iconUrl) {
      return [];
    }
    return [
      [snapshot.assetId, snapshot.iconUrl] as const,
      [snapshot.assetName.toLowerCase(), snapshot.iconUrl] as const,
    ];
  }));
  const fromSnapshots: Estimate[] = state.snapshots.map((snapshot) => ({
    assetId: snapshot.assetId,
    assetName: snapshot.assetName,
    category: snapshot.category,
    iconUrl: snapshot.iconUrl,
    sourceId: snapshot.sourceId,
    capturedAt: snapshot.capturedAt,
    priceEx: snapshot.priceEx,
    confidence: snapshot.confidence,
    liquidityScore: liquidityScoreForSnapshot(snapshot),
    priceField: "CurrentPrice",
    volumeEx: snapshot.volume24h,
  }));
  const fromEdges: Estimate[] = [];
  for (const edge of state.exchangeEdges) {
    const fromCategory = resolveCategory(categoryByAsset, categoryByName, edge.fromAssetId, edge.fromAssetName, edge.fromCategory);
    const toCategory = resolveCategory(categoryByAsset, categoryByName, edge.toAssetId, edge.toAssetName, edge.toCategory);
    if (edge.fromPriceEx && edge.fromPriceEx > 0) {
      fromEdges.push({
        assetId: edge.fromAssetId,
        assetName: edge.fromAssetName,
        ...fromCategory,
        iconUrl: edge.fromIconUrl ?? iconByAsset.get(edge.fromAssetId) ?? iconByAsset.get(edge.fromAssetName.toLowerCase()),
        sourceId: edge.sourceId,
        capturedAt: edge.capturedAt,
        priceEx: edge.fromPriceEx,
        confidence: edge.confidence,
        liquidityScore: Math.round(edge.confidence * 100),
        priceField: "SnapshotPairs.CurrencyOneData.RelativePrice",
        volumeEx: edge.volumeEx,
      });
    }
    if (edge.toPriceEx && edge.toPriceEx > 0) {
      fromEdges.push({
        assetId: edge.toAssetId,
        assetName: edge.toAssetName,
        ...toCategory,
        iconUrl: edge.toIconUrl ?? iconByAsset.get(edge.toAssetId) ?? iconByAsset.get(edge.toAssetName.toLowerCase()),
        sourceId: edge.sourceId,
        capturedAt: edge.capturedAt,
        priceEx: edge.toPriceEx,
        confidence: edge.confidence,
        liquidityScore: Math.round(edge.confidence * 100),
        priceField: "SnapshotPairs.CurrencyTwoData.RelativePrice",
        volumeEx: edge.volumeEx,
      });
    }
  }
  return [...fromSnapshots, ...fromEdges].filter((estimate) => Number.isFinite(estimate.priceEx) && estimate.priceEx > 0);
}

export function scanCrossCurrencyFlips(state: MarketState, options: ScanOptions = {}): Strategy[] {
  const generatedAt = state.refreshedAt;
  const minRoi = options.minRoi ?? 0.05;
  const estimates = estimatesFromState(state);
  const byAsset = new Map<string, Estimate[]>();
  const snapshotMatches = new Map<string, { index: number; snapshot: MarketState["snapshots"][number] }>();
  const strategies: Strategy[] = [];

  for (const [index, snapshot] of state.snapshots.entries()) {
    const match = { index, snapshot };
    const idKey = `id:${snapshot.assetId}`;
    const nameKey = `name:${JSON.stringify([normalizeAssetName(snapshot.assetName), snapshot.category])}`;
    if (!snapshotMatches.has(idKey)) snapshotMatches.set(idKey, match);
    if (!snapshotMatches.has(nameKey)) snapshotMatches.set(nameKey, match);
  }

  for (const estimate of estimates) {
    if (estimate.categoryAmbiguous) {
      continue;
    }
    const key = `${normalizeAssetName(estimate.assetName)}:${estimate.category ?? "unknown"}`;
    const assetEstimates = byAsset.get(key) ?? [];
    assetEstimates.push(estimate);
    byAsset.set(key, assetEstimates);
  }

  for (const assetEstimates of byAsset.values()) {
    const uniqueFields = new Set(assetEstimates.map((estimate) => `${estimate.sourceId}:${estimate.priceField}`));
    if (uniqueFields.size < 2) {
      continue;
    }
    let buy = assetEstimates[0];
    let sell = buy;
    for (let index = 1; index < assetEstimates.length; index += 1) {
      const estimate = assetEstimates[index];
      if (estimate.priceEx < buy.priceEx) buy = estimate;
      if (estimate.priceEx >= sell.priceEx) sell = estimate;
    }
    const sourceDisagreement = (sell.priceEx - buy.priceEx) / ((sell.priceEx + buy.priceEx) / 2);
    const uniqueSources = new Set(assetEstimates.map((estimate) => estimate.sourceId));
    if (uniqueSources.size < 2 && sourceDisagreement > 0.45) {
      continue;
    }
    const rawSize = ((buy.volumeEx ?? 100) / Math.max(buy.priceEx, 0.01)) * 0.05;
    const size = Math.max(1, Math.min(10, Math.floor(rawSize)));
    const capitalRequiredEx = buy.priceEx * size;
    const expectedSellValueEx = sell.priceEx * size;
    const grossProfitEx = expectedSellValueEx - capitalRequiredEx;
    const liquidityScore = Math.min(buy.liquidityScore, sell.liquidityScore);
    const freshest = Math.max(freshnessMinutes({ ...state.snapshots[0], capturedAt: buy.capturedAt }, generatedAt), freshnessMinutes({ ...state.snapshots[0], capturedAt: sell.capturedAt }, generatedAt));
    const buyName = normalizeAssetName(buy.assetName);
    const idMatch = snapshotMatches.get(`id:${buy.assetId}`);
    const nameMatch = snapshotMatches.get(`name:${JSON.stringify([buyName, buy.category])}`);
    const baseSnapshot = !idMatch || (nameMatch && nameMatch.index < idMatch.index)
      ? nameMatch?.snapshot
      : idMatch.snapshot;
    const features = baseSnapshot ? computePriceFeatures(baseSnapshot) : { momentum: 0, volatility: 0.12, ewma: buy.priceEx, spreadPersistence: 0.45 };
    const spreadPersistence = round(features.spreadPersistence);
    const wear = calculateWear({
      capitalEx: capitalRequiredEx,
      tradeValueEx: Math.max(capitalRequiredEx, expectedSellValueEx),
      steps: 3,
      freshnessMinutes: freshest,
      sourceDisagreement,
      volatility: features.volatility,
      liquidityScore,
      riskMultiplier: 0.7,
    });
    const netProfitEx = grossProfitEx - wear.totalWearEx;
    const netRoi = capitalRequiredEx > 0 ? netProfitEx / capitalRequiredEx : 0;
    if (
      netRoi < minRoi
      || liquidityScore < (options.minLiquidity ?? 15)
      || spreadPersistence < (options.minSpreadPersistence ?? 0)
      || sourceDisagreement > (options.maxSourceDisagreement ?? 1)
    ) {
      continue;
    }

    const prediction = scorePrediction({
      netRoi,
      liquidityScore,
      sourceDisagreement,
      freshnessMinutes: freshest,
      momentum: features.momentum,
      volatility: features.volatility,
      spreadPersistence,
    });
    const persistenceRiskReasons = spreadPersistence < 0.5
      ? [`Spread persistence proxy is ${round(spreadPersistence * 100)}%; require the same spread to survive one refresh before sizing up.`]
      : [];

    strategies.push({
      id: `flip-${buy.assetId}-${buy.sourceId}-${sell.sourceId}`.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      type: "cross_currency_flip",
      familyLabel: strategyFamilyLabel("cross_currency_flip"),
      title: `${buy.assetName} source spread`,
      league: state.league,
      realm: state.realm,
      generatedAt,
      freshnessMinutes: freshest,
      steps: [
        { action: "buy", assetName: buy.assetName, assetIconUrl: buy.iconUrl, quantity: size, priceEx: buy.priceEx, notes: `Manual buy if current quote still matches ${buy.sourceId}.` },
        { action: "sell", assetName: sell.assetName, assetIconUrl: sell.iconUrl, quantity: size, priceEx: sell.priceEx, notes: `Manual sell only after confirming ${sell.sourceId} estimate is still fillable.` },
      ],
      capitalRequiredEx: round(capitalRequiredEx),
      grossProfitEx: round(grossProfitEx),
      grossRoi: round(grossProfitEx / capitalRequiredEx),
      sourceDisagreement: round(sourceDisagreement),
      spreadPersistence,
      wear,
      netProfitEx: round(netProfitEx),
      netRoi: round(netRoi),
      expectedNetRoiNext1h: prediction.expectedNetRoiNext1h,
      volumeMinEx: round(Math.min(buy.volumeEx ?? capitalRequiredEx, sell.volumeEx ?? expectedSellValueEx)),
      maxRecommendedSizeEx: round(Math.min(capitalRequiredEx * 3, buy.volumeEx ? buy.volumeEx * 0.08 : capitalRequiredEx)),
      roundingLossEx: round(Math.max(0, Math.min(10, rawSize) - size) * buy.priceEx),
      liquidityScore,
      predictionScore: prediction.predictionScore,
      fillProbabilityEstimate: prediction.fillProbabilityEstimate,
      riskLevel: prediction.predictionScore >= 70 ? "medium" : "high",
      riskReasons: ["This scanner is driven by source/endpoint spread and is sensitive to stale quotes.", ...persistenceRiskReasons, ...prediction.riskReasons],
      predictionExplanation: prediction.explanation,
      sourceRefs: [
        { sourceId: buy.sourceId, assetId: buy.assetId, assetName: buy.assetName, category: buy.category, iconUrl: buy.iconUrl, capturedAt: buy.capturedAt, priceField: buy.priceField, priceEx: buy.priceEx },
        { sourceId: sell.sourceId, assetId: sell.assetId, assetName: sell.assetName, category: sell.category, iconUrl: sell.iconUrl, capturedAt: sell.capturedAt, priceField: sell.priceField, priceEx: sell.priceEx },
      ],
      manualExecution: [
        `Step 1: verify the ${buy.sourceId} buy quote for ${buy.assetName} at about ${round(buy.priceEx)} Ex each.`,
        `Step 2: pay about ${round(capitalRequiredEx)} Ex to buy ${size} ${buy.assetName}; use the smaller visible side as the size cap.`,
        `Step 3: sell ${size} ${sell.assetName} through ${sell.sourceId}; expected gross return is about ${round(expectedSellValueEx)} Ex.`,
        `Step 4: expected net profit is ${round(netProfitEx)} Ex after total wear ${round(wear.totalWearEx)} Ex and total gold cost ${wear.goldCost}.`,
        `Spread persistence proxy is ${round(spreadPersistence * 100)}%; abort if the same source spread is absent on refresh.`,
        `Abort if either side moved, lacks visible counterparties, or visible net ROI falls below ${round(minRoi * 100)}%.`,
      ],
      rejectConditions: [
        "Only one source or endpoint estimate is available.",
        "The spread is consumed by slippage, gold cost, stale data, or source disagreement wear.",
      ],
    });
  }

  return strategies;
}
