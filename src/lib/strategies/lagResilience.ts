import { normalizeAssetName } from "@/lib/db/marketRows";
import { clamp, round } from "@/lib/market/currencyUnits";
import { computePriceFeatures } from "@/lib/prediction/features";
import type { MarketSnapshot, MarketState, Strategy, StrategyLagResilience, StrategyLiveBreakEven } from "@/lib/types";

const MIN_LAG_HORIZON_MINUTES = 60;
const LIVE_PROFIT_FLOOR_ROI = 0.05;

type LagResilienceContext = {
  snapshotsById: Map<string, MarketSnapshot[]>;
  snapshotsByName: Map<string, MarketSnapshot[]>;
  volatilityCache: Map<MarketSnapshot, number>;
};

export function createLagResilienceContext(state: MarketState): LagResilienceContext {
  const snapshotsById = new Map<string, MarketSnapshot[]>();
  const snapshotsByName = new Map<string, MarketSnapshot[]>();
  for (const snapshot of state.snapshots) {
    const idList = snapshotsById.get(snapshot.assetId);
    if (idList) {
      idList.push(snapshot);
    } else {
      snapshotsById.set(snapshot.assetId, [snapshot]);
    }
    const norm = normalizeAssetName(snapshot.assetName);
    const nameList = snapshotsByName.get(norm);
    if (nameList) {
      nameList.push(snapshot);
    } else {
      snapshotsByName.set(norm, [snapshot]);
    }
  }
  return {
    snapshotsById,
    snapshotsByName,
    volatilityCache: new Map(),
  };
}

function snapshotVolatility(ctx: LagResilienceContext, snapshot: MarketSnapshot): number {
  const cached = ctx.volatilityCache.get(snapshot);
  if (cached !== undefined) {
    return cached;
  }
  const vol = computePriceFeatures(snapshot).volatility;
  const safe = Number.isFinite(vol) ? Math.max(0, vol) : 0.08;
  ctx.volatilityCache.set(snapshot, safe);
  return safe;
}

function lookupSnapshots(ctx: LagResilienceContext, assetId?: string, assetName?: string): MarketSnapshot[] {
  if (assetId) {
    const byId = ctx.snapshotsById.get(assetId);
    if (byId && byId.length > 0) {
      return byId;
    }
  }
  if (assetName) {
    const byName = ctx.snapshotsByName.get(normalizeAssetName(assetName));
    if (byName && byName.length > 0) {
      return byName;
    }
  }
  return [];
}

function strategyVolatility(strategy: Strategy, ctx: LagResilienceContext): number {
  let maxVol: number | undefined;
  for (const ref of strategy.sourceRefs) {
    for (const snapshot of lookupSnapshots(ctx, ref.assetId, ref.assetName)) {
      const vol = snapshotVolatility(ctx, snapshot);
      maxVol = maxVol === undefined ? vol : Math.max(maxVol, vol);
    }
  }
  if (maxVol !== undefined) {
    return maxVol;
  }
  const wearImplied = strategy.capitalRequiredEx > 0
    ? (strategy.wear.volatilityWearEx / strategy.capitalRequiredEx) * 3
    : 0.08;
  return clamp(Number.isFinite(wearImplied) && wearImplied > 0 ? wearImplied : 0.08, 0.02, 0.35);
}

function recipeHistoricalSurvivalRatio(strategy: Strategy, ctx: LagResilienceContext): number | undefined {
  if (strategy.type !== "recipe_3_to_1") {
    return undefined;
  }
  const buyStep = strategy.steps.find((step) => step.action === "buy");
  const sellStep = strategy.steps.find((step) => step.action === "sell");
  if (!buyStep || !sellStep || !(buyStep.quantity > 0) || !(sellStep.quantity > 0)) {
    return undefined;
  }
  const buyRef = strategy.sourceRefs.find((ref) => ref.assetId && ref.assetName === buyStep.assetName) ?? strategy.sourceRefs[0];
  const sellRef = strategy.sourceRefs.find((ref) => ref.assetId && ref.assetName === sellStep.assetName) ?? strategy.sourceRefs[1];
  const inSnap = lookupSnapshots(ctx, buyRef?.assetId, buyStep.assetName)[0];
  const outSnap = lookupSnapshots(ctx, sellRef?.assetId, sellStep.assetName)[0];
  if (!inSnap?.history?.length || !outSnap?.history?.length) {
    return undefined;
  }

  const outByTime = new Map<string, number>();
  for (const point of outSnap.history) {
    if (Number.isFinite(point.priceEx) && point.priceEx > 0) {
      outByTime.set(point.time, point.priceEx);
    }
  }
  const ratioPerUnit = buyStep.quantity / sellStep.quantity;
  let comparable = 0;
  let profitable = 0;
  for (const point of inSnap.history) {
    const outPrice = outByTime.get(point.time);
    if (outPrice && Number.isFinite(point.priceEx) && point.priceEx > 0) {
      comparable += 1;
      if (outPrice > point.priceEx * ratioPerUnit * 1.1) {
        profitable += 1;
      }
    }
  }
  if (comparable < 2) {
    return undefined;
  }
  return round(profitable / comparable, 3);
}

function buildLiveBreakEven(strategy: Strategy): StrategyLiveBreakEven {
  const capital = Math.max(strategy.capitalRequiredEx, 0.0001);
  const wearRoi = strategy.wear.totalWearEx / capital;

  if (strategy.type === "recipe_3_to_1") {
    const buyStep = strategy.steps.find((step) => step.action === "buy") ?? strategy.steps[0];
    const sellStep = strategy.steps.find((step) => step.action === "sell") ?? strategy.steps[strategy.steps.length - 1];
    const inQty = Math.max(1, buyStep?.quantity ?? 3);
    const outQty = Math.max(1, sellStep?.quantity ?? 1);
    const buyPrice = buyStep?.priceEx ?? strategy.sourceRefs[0]?.priceEx ?? 0;
    const sellPrice = sellStep?.priceEx ?? strategy.sourceRefs[1]?.priceEx ?? strategy.sourceRefs[strategy.sourceRefs.length - 1]?.priceEx ?? 0;
    const maxBuyPriceEx = sellPrice > 0
      ? round(Math.max(0, (sellPrice * outQty - strategy.wear.totalWearEx) / (inQty * (1 + LIVE_PROFIT_FLOOR_ROI))), 4)
      : undefined;
    const minSellPriceEx = buyPrice > 0
      ? round((buyPrice * inQty * (1 + LIVE_PROFIT_FLOOR_ROI) + strategy.wear.totalWearEx) / outQty, 4)
      : undefined;
    return {
      maxBuyPriceEx,
      minSellPriceEx,
      maxSlippageTolerancePct: round(Math.max(0, (strategy.netRoi - LIVE_PROFIT_FLOOR_ROI) * 100), 1),
      summary: maxBuyPriceEx !== undefined && minSellPriceEx !== undefined
        ? `Alva live guard: buy input <= ${maxBuyPriceEx} Ex (or sell output >= ${minSellPriceEx} Ex) to keep >= 5% net margin.`
        : "Verify live Alva input and output quotes stay above craft wear + 5% margin.",
    };
  }

  if (strategy.type === "cross_currency_flip") {
    const buyStep = strategy.steps.find((step) => step.action === "buy") ?? strategy.steps[0];
    const sellStep = strategy.steps.find((step) => step.action === "sell") ?? strategy.steps[strategy.steps.length - 1];
    const qty = Math.max(1, buyStep?.quantity ?? 1);
    const wearPerUnit = strategy.wear.totalWearEx / qty;
    const buyPrice = buyStep?.priceEx ?? strategy.sourceRefs[0]?.priceEx ?? 0;
    const sellPrice = sellStep?.priceEx ?? strategy.sourceRefs[1]?.priceEx ?? 0;
    const maxBuyPriceEx = sellPrice > 0
      ? round(Math.max(0, (sellPrice - wearPerUnit) / (1 + LIVE_PROFIT_FLOOR_ROI)), 4)
      : undefined;
    const minSellPriceEx = buyPrice > 0
      ? round(buyPrice * (1 + LIVE_PROFIT_FLOOR_ROI) + wearPerUnit, 4)
      : undefined;
    return {
      maxBuyPriceEx,
      minSellPriceEx,
      maxSlippageTolerancePct: round(Math.max(0, (strategy.netRoi - LIVE_PROFIT_FLOOR_ROI) * 100), 1),
      summary: maxBuyPriceEx !== undefined && minSellPriceEx !== undefined
        ? `Alva live guard: buy <= ${maxBuyPriceEx} Ex and confirm live sell >= ${minSellPriceEx} Ex.`
        : "Verify live bid/ask covers wear + 5% margin before committing.",
    };
  }

  const minLoopMultiplier = round(1 + wearRoi + LIVE_PROFIT_FLOOR_ROI, 4);
  const maxSlippageTolerancePct = round(Math.max(0, (strategy.netRoi - LIVE_PROFIT_FLOOR_ROI) * 100), 1);
  return {
    minLoopMultiplier,
    maxSlippageTolerancePct,
    summary: `Alva Maker guard: live loop product must stay >= ${minLoopMultiplier}x (max ${maxSlippageTolerancePct}% decay from 1h snapshot).`,
  };
}

export function evaluateStrategyLagResilience(
  strategy: Strategy,
  ctx: LagResilienceContext,
): StrategyLagResilience {
  const lagHorizonMinutes = Math.max(MIN_LAG_HORIZON_MINUTES, Math.round(Number.isFinite(strategy.freshnessMinutes) ? strategy.freshnessMinutes : 0));
  const lagHours = lagHorizonMinutes / 60;
  const assetVolatility = strategyVolatility(strategy, ctx);
  const uniqueSources = new Set(strategy.sourceRefs.map((ref) => ref.sourceId));
  const sameSourceFlip = strategy.type === "cross_currency_flip" && uniqueSources.size <= 1;

  // Correlated recipe pairs drift less than independent multi-leg exchange rates;
  // same-source endpoint flips decay fastest under 1h lag.
  const legFactor = strategy.type === "recipe_3_to_1"
    ? 0.75
    : strategy.type === "cross_currency_flip"
      ? (sameSourceFlip ? 1.8 : 1.15)
      : Math.sqrt(Math.max(1, strategy.steps.length));

  const volatilityDragRoi = round(clamp(assetVolatility * 1.5 * legFactor * Math.sqrt(lagHours), 0.015, 0.65), 4);
  const lagAdjustedNetRoi = round(strategy.netRoi - volatilityDragRoi, 4);
  const lagAdjustedNetProfitEx = round(strategy.capitalRequiredEx * lagAdjustedNetRoi, 4);

  // Passive limit orders (Maker) on Alva avoid roughly half of market-taking slippage wear.
  const slippageRoi = strategy.capitalRequiredEx > 0 ? strategy.wear.slippageWearEx / strategy.capitalRequiredEx : 0;
  const makerSpreadEdgeRoi = round(clamp(slippageRoi * 0.5, 0, 0.04), 4);
  const makerAdjustedNetRoi = round(strategy.netRoi - volatilityDragRoi * 0.75 + makerSpreadEdgeRoi, 4);

  const familyHalfLifePrior = strategy.type === "recipe_3_to_1"
    ? 24
    : strategy.type === "triangular"
      ? 10
      : strategy.type === "quadrilateral"
        ? 4
        : strategy.type === "multi_hop"
          ? -8
          : sameSourceFlip ? -18 : 4;

  const historicalSpreadSurvivalRatio = recipeHistoricalSurvivalRatio(strategy, ctx);
  const historicalBonus = historicalSpreadSurvivalRatio !== undefined
    ? (historicalSpreadSurvivalRatio - 0.5) * 24
    : 0;

  const rawPersistence =
    clamp(strategy.spreadPersistence, 0, 1) * 28
    + clamp(strategy.liquidityScore / 100, 0, 1) * 22
    + clamp(1 - strategy.sourceDisagreement / 0.35, 0, 1) * 16
    + familyHalfLifePrior
    + clamp(lagAdjustedNetRoi * 35, -18, 22)
    + historicalBonus;
  const persistenceScore = Math.round(clamp(rawPersistence, 0, 100));

  const survivesHistoryGate = historicalSpreadSurvivalRatio === undefined || historicalSpreadSurvivalRatio >= 0.5;
  const isHighTier = !sameSourceFlip
    && strategy.type !== "multi_hop"
    && lagAdjustedNetRoi >= 0.08
    && persistenceScore >= 62
    && strategy.liquidityScore >= 35
    && survivesHistoryGate;

  const isMediumTier = !isHighTier
    && !sameSourceFlip
    && makerAdjustedNetRoi >= 0.05
    && persistenceScore >= 46
    && strategy.liquidityScore >= 25;

  const tier: StrategyLagResilience["tier"] = isHighTier ? "high" : isMediumTier ? "medium" : "low";
  const makerReady = isHighTier || (isMediumTier && strategy.type === "recipe_3_to_1" && makerAdjustedNetRoi >= 0.08 && survivesHistoryGate);
  const executionMode: StrategyLagResilience["executionMode"] = makerReady
    ? "maker_preferred"
    : tier === "medium"
      ? "hybrid_limit"
      : "verify_only";

  const liveBreakEven = buildLiveBreakEven(strategy);
  const rationale = makerReady
    ? `Survives ${lagHorizonMinutes}m lag cushion (-${round(volatilityDragRoi * 100, 1)}% vol buffer); suitable for passive Alva limit orders.`
    : tier === "medium"
      ? `Borderline after ${lagHorizonMinutes}m volatility drag (-${round(volatilityDragRoi * 100, 1)}%); use passive limit orders and verify live quote first.`
      : sameSourceFlip
        ? "Same-source endpoint lag spread decays quickly under 1h delay; verify live order book before acting."
        : `Thin margin or high drift risk under ${lagHorizonMinutes}m snapshot delay; treat as watch-only until verified live.`;

  return {
    tier,
    makerReady,
    executionMode,
    lagHorizonMinutes,
    volatilityDragRoi,
    lagAdjustedNetRoi,
    lagAdjustedNetProfitEx,
    makerSpreadEdgeRoi,
    makerAdjustedNetRoi,
    persistenceScore,
    ...(historicalSpreadSurvivalRatio !== undefined ? { historicalSpreadSurvivalRatio } : {}),
    liveBreakEven,
    rationale,
  };
}

export function attachLagResilience(strategies: Strategy[], state: MarketState): Strategy[] {
  const ctx = createLagResilienceContext(state);
  return strategies.map((strategy) => ({
    ...strategy,
    lagResilience: evaluateStrategyLagResilience(strategy, ctx),
  }));
}
