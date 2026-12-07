import { round } from "@/lib/market/currencyUnits";
import { normalizeAssetName } from "@/lib/db/marketRows";
import { liquidityScoreForSnapshot } from "@/lib/market/liquidity";
import { minutesBetween } from "@/lib/market/snapshots";
import { calculateWear } from "@/lib/market/wear";
import { computePriceFeatures } from "@/lib/prediction/features";
import { scorePrediction } from "@/lib/prediction/score";
import { buildReferencePriceMap } from "@/lib/strategies/graph/buildExchangeGraph";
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
  normalizeCached: (name: string) => string,
  assetId: string,
  assetName: string,
  explicitCategory?: string,
): { category?: string; categoryAmbiguous?: boolean } {
  const category = explicitCategory ?? categoryByAsset.get(assetId);
  if (category) {
    return { category };
  }
  const nameCategory = categoryByName.get(normalizeCached(assetName));
  return {
    category: nameCategory ?? undefined,
    categoryAmbiguous: nameCategory === null,
  };
}

type AssetEstimateBucket = {
  buy: Estimate;
  sell: Estimate;
  firstSourceId: string;
  firstFieldKey: string;
  hasMultipleFields: boolean;
  hasMultipleSources: boolean;
};

function addEstimateToBucket(
  buckets: Map<string, AssetEstimateBucket>,
  key: string,
  estimate: Estimate,
) {
  const fieldKey = `${estimate.sourceId}:${estimate.priceField}`;
  const bucket = buckets.get(key);
  if (!bucket) {
    buckets.set(key, {
      buy: estimate,
      sell: estimate,
      firstSourceId: estimate.sourceId,
      firstFieldKey: fieldKey,
      hasMultipleFields: false,
      hasMultipleSources: false,
    });
    return;
  }
  if (!bucket.hasMultipleFields && fieldKey !== bucket.firstFieldKey) {
    bucket.hasMultipleFields = true;
  }
  if (!bucket.hasMultipleSources && estimate.sourceId !== bucket.firstSourceId) {
    bucket.hasMultipleSources = true;
  }
  if (estimate.priceEx < bucket.buy.priceEx) {
    bucket.buy = estimate;
  }
  if (estimate.priceEx >= bucket.sell.priceEx) {
    bucket.sell = estimate;
  }
}

export function scanCrossCurrencyFlips(state: MarketState, options: ScanOptions = {}): Strategy[] {
  const generatedAt = state.refreshedAt;
  const minRoi = options.minRoi ?? 0.05;
  const normalizedNameCache = new Map<string, string>();
  const lowerNameCache = new Map<string, string>();
  const normalizeCached = (name: string): string => {
    let cached = normalizedNameCache.get(name);
    if (cached === undefined) {
      cached = normalizeAssetName(name);
      normalizedNameCache.set(name, cached);
    }
    return cached;
  };
  const lowerCached = (name: string): string => {
    let cached = lowerNameCache.get(name);
    if (cached === undefined) {
      cached = name.toLowerCase();
      lowerNameCache.set(name, cached);
    }
    return cached;
  };

  const categoryByAsset = new Map<string, string>();
  const categoryByName = new Map<string, string | null>();
  const iconByAsset = new Map<string, string>();
  const buckets = new Map<string, AssetEstimateBucket>();
  const snapshotMatches = new Map<string, { index: number; snapshot: MarketState["snapshots"][number] }>();
  const strategies: Strategy[] = [];

  for (let index = 0; index < state.snapshots.length; index += 1) {
    const snapshot = state.snapshots[index];
    const norm = normalizeCached(snapshot.assetName);
    categoryByAsset.set(snapshot.assetId, snapshot.category);
    setUniqueCategory(categoryByName, norm, snapshot.category);
    if (snapshot.iconUrl) {
      iconByAsset.set(snapshot.assetId, snapshot.iconUrl);
      iconByAsset.set(lowerCached(snapshot.assetName), snapshot.iconUrl);
    }
    const match = { index, snapshot };
    const idKey = `id:${snapshot.assetId}`;
    const nameKey = `name:${norm}\0${snapshot.category}`;
    if (!snapshotMatches.has(idKey)) snapshotMatches.set(idKey, match);
    if (!snapshotMatches.has(nameKey)) snapshotMatches.set(nameKey, match);

    if (Number.isFinite(snapshot.priceEx) && snapshot.priceEx > 0) {
      addEstimateToBucket(buckets, `${norm}:${snapshot.category}`, {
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
      });
    }
  }

  const referencePrices = buildReferencePriceMap(state.snapshots);
  const isConsistentWithReference = (assetId: string, assetName: string, priceEx: number): boolean => {
    const band = referencePrices.get(assetId) ?? referencePrices.get(lowerCached(assetName));
    if (!band) {
      return true;
    }
    const lowRatio = priceEx / band.max;
    const highRatio = priceEx / band.min;
    return Number.isFinite(lowRatio) && Number.isFinite(highRatio) && highRatio >= 0.4 && lowRatio <= 2.5;
  };

  for (const edge of state.exchangeEdges) {
    const liq = Math.round(edge.confidence * 100);
    if (
      edge.fromPriceEx
      && Number.isFinite(edge.fromPriceEx)
      && edge.fromPriceEx > 0
      && isConsistentWithReference(edge.fromAssetId, edge.fromAssetName, edge.fromPriceEx)
    ) {
      const fromCategory = resolveCategory(categoryByAsset, categoryByName, normalizeCached, edge.fromAssetId, edge.fromAssetName, edge.fromCategory);
      if (!fromCategory.categoryAmbiguous) {
        const norm = normalizeCached(edge.fromAssetName);
        addEstimateToBucket(buckets, `${norm}:${fromCategory.category ?? "unknown"}`, {
          assetId: edge.fromAssetId,
          assetName: edge.fromAssetName,
          category: fromCategory.category,
          iconUrl: edge.fromIconUrl ?? iconByAsset.get(edge.fromAssetId) ?? iconByAsset.get(lowerCached(edge.fromAssetName)),
          sourceId: edge.sourceId,
          capturedAt: edge.capturedAt,
          priceEx: edge.fromPriceEx,
          confidence: edge.confidence,
          liquidityScore: liq,
          priceField: "SnapshotPairs.CurrencyOneData.RelativePrice",
          volumeEx: edge.volumeEx,
        });
      }
    }
    if (
      edge.toPriceEx
      && Number.isFinite(edge.toPriceEx)
      && edge.toPriceEx > 0
      && isConsistentWithReference(edge.toAssetId, edge.toAssetName, edge.toPriceEx)
    ) {
      const toCategory = resolveCategory(categoryByAsset, categoryByName, normalizeCached, edge.toAssetId, edge.toAssetName, edge.toCategory);
      if (!toCategory.categoryAmbiguous) {
        const norm = normalizeCached(edge.toAssetName);
        addEstimateToBucket(buckets, `${norm}:${toCategory.category ?? "unknown"}`, {
          assetId: edge.toAssetId,
          assetName: edge.toAssetName,
          category: toCategory.category,
          iconUrl: edge.toIconUrl ?? iconByAsset.get(edge.toAssetId) ?? iconByAsset.get(lowerCached(edge.toAssetName)),
          sourceId: edge.sourceId,
          capturedAt: edge.capturedAt,
          priceEx: edge.toPriceEx,
          confidence: edge.confidence,
          liquidityScore: liq,
          priceField: "SnapshotPairs.CurrencyTwoData.RelativePrice",
          volumeEx: edge.volumeEx,
        });
      }
    }
  }

  for (const bucket of buckets.values()) {
    if (!bucket.hasMultipleFields) {
      continue;
    }
    const { buy, sell } = bucket;
    const sameSourceLag = buy.sourceId === sell.sourceId;
    const sourceDisagreement = (sell.priceEx - buy.priceEx) / ((sell.priceEx + buy.priceEx) / 2);
    if (sameSourceLag && sourceDisagreement > 0.35) {
      continue;
    }
    // Size conservatively using the tighter visible side (both buy and sell depth).
    const bottleneckVolumeEx = Math.min(buy.volumeEx ?? 100, sell.volumeEx ?? buy.volumeEx ?? 100);
    const rawSize = (bottleneckVolumeEx / Math.max(buy.priceEx, 0.01)) * 0.05;
    const size = Math.max(1, Math.min(10, Math.floor(rawSize)));
    const capitalRequiredEx = buy.priceEx * size;
    const expectedSellValueEx = sell.priceEx * size;
    const grossProfitEx = expectedSellValueEx - capitalRequiredEx;
    const liquidityScore = Math.min(buy.liquidityScore, sell.liquidityScore);
    const freshest = Math.max(minutesBetween(generatedAt, buy.capturedAt), minutesBetween(generatedAt, sell.capturedAt));
    const buyName = normalizeCached(buy.assetName);
    const idMatch = snapshotMatches.get(`id:${buy.assetId}`);
    const nameMatch = buy.category !== undefined ? snapshotMatches.get(`name:${buyName}\0${buy.category}`) : undefined;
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
      riskMultiplier: sameSourceLag ? 0.95 : 0.7,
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
      maxRecommendedSizeEx: round(Math.min(capitalRequiredEx * 3, bottleneckVolumeEx * 0.08)),
      roundingLossEx: round(Math.max(0, Math.min(10, rawSize) - size) * buy.priceEx),
      liquidityScore,
      predictionScore: prediction.predictionScore,
      fillProbabilityEstimate: prediction.fillProbabilityEstimate,
      riskLevel: prediction.predictionScore >= 70 ? "medium" : "high",
      riskReasons: [
        "This scanner is driven by source/endpoint spread and is sensitive to stale quotes.",
        ...(sameSourceLag ? ["Buy and sell quotes come from the same source's different endpoints; extra lag wear is applied."] : []),
        ...persistenceRiskReasons,
        ...prediction.riskReasons,
      ],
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
