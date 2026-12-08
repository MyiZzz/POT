import { normalizeAssetName } from "@/lib/db/marketRows";
import { clamp, maxDrawdownFromSeries, median, round } from "@/lib/market/currencyUnits";
import { buildExchangeGraph, buildReferencePriceMap, DEFAULT_EXCHANGE_GRAPH_OPTIONS } from "@/lib/strategies/graph/buildExchangeGraph";
import { buildRouteExecutionPlan } from "@/lib/strategies/graph/executionPlan";
import { scanStrategies } from "@/lib/strategies/ranking";
import type { BacktestResult, BacktestTrade, ExchangeRateEdge, MarketState, Strategy, StrategyType } from "@/lib/types";
import { DEFAULT_LEAGUE } from "@/lib/types";

const BACKTEST_STRATEGY_TYPES: StrategyType[] = [
  "recipe_3_to_1",
  "cross_currency_flip",
  "triangular",
  "quadrilateral",
  "multi_hop",
];

const emptyTypeStats = (): Record<StrategyType, { count: number; netRoi: number; winRate: number }> => ({
  cross_currency_flip: { count: 0, netRoi: 0, winRate: 0 },
  recipe_3_to_1: { count: 0, netRoi: 0, winRate: 0 },
  triangular: { count: 0, netRoi: 0, winRate: 0 },
  quadrilateral: { count: 0, netRoi: 0, winRate: 0 },
  multi_hop: { count: 0, netRoi: 0, winRate: 0 },
});

function maxDrawdown(equity: { equityEx: number }[]): number {
  return maxDrawdownFromSeries(equity.map((point) => point.equityEx));
}

type NextStateIndex = {
  priceById: Map<string, number>;
  priceByName: Map<string, number>;
  priceBySourceAsset: Map<string, number>;
  edgeByPair: Map<string, ExchangeRateEdge>;
};

function buildNextStateIndex(nextState: MarketState): NextStateIndex {
  const referencePrices = buildReferencePriceMap(nextState.snapshots);
  const priceById = new Map<string, number>();
  const priceByName = new Map<string, number>();
  const priceBySourceAsset = new Map<string, number>();

  const byId = new Map<string, number[]>();
  const byName = new Map<string, number[]>();
  for (const snapshot of nextState.snapshots) {
    if (!Number.isFinite(snapshot.priceEx) || snapshot.priceEx <= 0) {
      continue;
    }
    const norm = normalizeAssetName(snapshot.assetName);
    const idList = byId.get(snapshot.assetId) ?? [];
    idList.push(snapshot.priceEx);
    byId.set(snapshot.assetId, idList);
    const nameList = byName.get(norm) ?? [];
    nameList.push(snapshot.priceEx);
    byName.set(norm, nameList);
    priceBySourceAsset.set(`${snapshot.sourceId}:${snapshot.assetId}`, snapshot.priceEx);
    priceBySourceAsset.set(`${snapshot.sourceId}:${norm}`, snapshot.priceEx);
  }
  for (const [id, prices] of byId) {
    priceById.set(id, median(prices));
  }
  for (const [name, prices] of byName) {
    priceByName.set(name, median(prices));
  }

  const nextGraph = buildExchangeGraph(nextState.exchangeEdges, {
    ...DEFAULT_EXCHANGE_GRAPH_OPTIONS,
    referencePricesByAsset: referencePrices,
  });
  const edgeByPair = new Map<string, ExchangeRateEdge>();
  for (const edge of nextGraph.edges) {
    const key = `${edge.fromAssetId}->${edge.toAssetId}`;
    const existing = edgeByPair.get(key);
    if (!existing || edge.rate > existing.rate) {
      edgeByPair.set(key, edge);
    }
    const nameKey = `${normalizeAssetName(edge.fromAssetName)}->${normalizeAssetName(edge.toAssetName)}`;
    const existingByName = edgeByPair.get(nameKey);
    if (!existingByName || edge.rate > existingByName.rate) {
      edgeByPair.set(nameKey, edge);
    }
  }

  return { priceById, priceByName, priceBySourceAsset, edgeByPair };
}

function lookupNextPrice(
  nextIndex: NextStateIndex,
  assetId?: string,
  assetName?: string,
  sourceId?: string,
): number | undefined {
  if (sourceId && assetId) {
    const exact = nextIndex.priceBySourceAsset.get(`${sourceId}:${assetId}`);
    if (exact && exact > 0) return exact;
  }
  if (sourceId && assetName) {
    const bySrcName = nextIndex.priceBySourceAsset.get(`${sourceId}:${normalizeAssetName(assetName)}`);
    if (bySrcName && bySrcName > 0) return bySrcName;
  }
  if (assetId) {
    const byId = nextIndex.priceById.get(assetId);
    if (byId && byId > 0) return byId;
  }
  if (assetName) {
    const byName = nextIndex.priceByName.get(normalizeAssetName(assetName));
    if (byName && byName > 0) return byName;
  }
  return undefined;
}

function evaluateStrategyAtNextWindow(
  strategy: Strategy,
  nextIndex: NextStateIndex,
  executionStyle: "taker" | "maker" = "taker",
): { realizedNetRoi: number; reason: string } {
  const capital = Math.max(strategy.capitalRequiredEx, 0.0001);
  const wearRoi = strategy.wear.totalWearEx / capital;
  const makerEdge = executionStyle === "maker" ? (strategy.lagResilience?.makerSpreadEdgeRoi ?? 0) : 0;
  const executionHaircut = executionStyle === "maker" ? 0.006 : 0.015;

  if (strategy.type === "recipe_3_to_1") {
    const sellStep = strategy.steps.find((step) => step.action === "sell") ?? strategy.steps[strategy.steps.length - 1];
    const sellRef = strategy.sourceRefs.find((ref) => ref.assetId && ref.assetName === sellStep?.assetName) ?? strategy.sourceRefs[1];
    const nextOutPrice = lookupNextPrice(nextIndex, sellRef?.assetId, sellStep?.assetName ?? sellRef?.assetName);
    if (nextOutPrice === undefined) {
      return {
        realizedNetRoi: -Math.max(0.05, wearRoi),
        reason: "Recipe output lacked visible T+1 market quote.",
      };
    }
    const outputQty = sellStep?.quantity ?? 1;
    const realizedGrossRoi = (nextOutPrice * outputQty - capital) / capital;
    const realizedNetRoi = clamp(realizedGrossRoi - wearRoi - executionHaircut + makerEdge, -0.95, 3);
    return {
      realizedNetRoi,
      reason: realizedNetRoi > 0
        ? "Recipe output held value above craft cost and wear at T+1."
        : "Recipe output dropped below craft cost and wear at T+1.",
    };
  }

  if (strategy.type === "cross_currency_flip") {
    const buyStep = strategy.steps.find((step) => step.action === "buy") ?? strategy.steps[0];
    const sellStep = strategy.steps.find((step) => step.action === "sell") ?? strategy.steps[strategy.steps.length - 1];
    const sellRef = strategy.sourceRefs[1] ?? strategy.sourceRefs[0];
    const buyPrice = buyStep?.priceEx ?? strategy.sourceRefs[0]?.priceEx ?? 0;
    const nextSellPrice = lookupNextPrice(
      nextIndex,
      sellRef?.assetId,
      sellStep?.assetName ?? sellRef?.assetName,
      sellRef?.sourceId,
    );
    if (!(buyPrice > 0) || nextSellPrice === undefined) {
      return {
        realizedNetRoi: -Math.max(0.04, wearRoi),
        reason: "Flip exit quote disappeared before T+1 validation.",
      };
    }
    const realizedGrossRoi = (nextSellPrice - buyPrice) / buyPrice;
    const realizedNetRoi = clamp(realizedGrossRoi - wearRoi - executionHaircut + makerEdge, -0.95, 3);
    return {
      realizedNetRoi,
      reason: realizedNetRoi > 0
        ? "Flip exit quote stayed above entry cost and wear at T+1."
        : "Flip spread reverted before T+1 exit.",
    };
  }

  // Graph cycle routes: triangular, quadrilateral, multi_hop
  const nextEdges: ExchangeRateEdge[] = [];
  for (let i = 0; i < strategy.sourceRefs.length; i += 1) {
    const fromRef = strategy.sourceRefs[i];
    const toRef = strategy.sourceRefs[(i + 1) % strategy.sourceRefs.length];
    const matched = nextIndex.edgeByPair.get(`${fromRef.assetId}->${toRef.assetId}`)
      ?? (fromRef.assetName && toRef.assetName
        ? nextIndex.edgeByPair.get(`${normalizeAssetName(fromRef.assetName)}->${normalizeAssetName(toRef.assetName)}`)
        : undefined);
    if (!matched) {
      return {
        realizedNetRoi: -Math.max(0.03, wearRoi * 0.6),
        reason: "One or more route legs vanished before T+1 completion.",
      };
    }
    nextEdges.push(matched);
  }
  if (nextEdges.length === 0) {
    return {
      realizedNetRoi: -Math.max(0.03, wearRoi),
      reason: "Route had no verifiable legs at T+1.",
    };
  }
  const nextPlan = buildRouteExecutionPlan(nextEdges, { capitalEx: capital });
  if (!nextPlan.feasible) {
    return {
      realizedNetRoi: -Math.max(0.03, wearRoi * 0.6),
      reason: "Route became infeasible under T+1 integer lot sizes.",
    };
  }
  const nextGrossRoi = nextPlan.realizedProduct - 1;
  const realizedNetRoi = clamp(nextGrossRoi - wearRoi - executionHaircut + makerEdge, -0.95, 3);
  return {
    realizedNetRoi,
    reason: realizedNetRoi > 0
      ? "Cycle rates persisted and closed profitably at T+1."
      : "Cycle spread compressed below wear and execution haircut at T+1.",
  };
}

function selectFamilyBalancedStrategies(
  strategies: Strategy[],
  maxTradesPerWindow: number,
  maxTradesPerType: number,
): Strategy[] {
  const selected: Strategy[] = [];
  for (const type of BACKTEST_STRATEGY_TYPES) {
    selected.push(...strategies.filter((strategy) => strategy.type === type).slice(0, maxTradesPerType));
  }
  return selected.slice(0, maxTradesPerWindow);
}

export function runBacktest(options?: {
  from?: string;
  to?: string;
  league?: string;
  capitalEx?: number;
  states?: MarketState[];
  scanTop?: number;
  minRoi?: number;
  minLiquidity?: number;
  maxTradesPerWindow?: number;
  maxTradesPerType?: number;
  lagResilientOnly?: boolean;
  executionStyle?: "taker" | "maker";
}): BacktestResult {
  const states = options?.states ?? [];
  const from = options?.from ?? states[0]?.refreshedAt ?? "unavailable";
  const to = options?.to ?? states[states.length - 1]?.refreshedAt ?? "unavailable";
  const capitalEx = options?.capitalEx ?? 1000;
  const scanTop = options?.scanTop ?? 50;
  const minRoi = options?.minRoi ?? 0.02;
  const minLiquidity = options?.minLiquidity ?? 10;
  const maxTradesPerWindow = options?.maxTradesPerWindow ?? 5;
  const maxTradesPerType = options?.maxTradesPerType ?? 1;
  const lagResilientOnly = options?.lagResilientOnly ?? false;
  const executionStyle = options?.executionStyle ?? "taker";
  const trades: BacktestTrade[] = [];
  const equityCurve = [{ time: from, equityEx: capitalEx }];
  let equity = capitalEx;
  let grossRoiSum = 0;
  let rejected = 0;

  for (let index = 0; index < Math.max(0, states.length - 1); index += 1) {
    const state = states[index];
    const nextState = states[index + 1];
    const strategies = scanStrategies(state, { top: scanTop, minRoi, minLiquidity, lagResilientOnly });
    const selectedStrategies = selectFamilyBalancedStrategies(strategies, maxTradesPerWindow, maxTradesPerType);
    const nextIndex = buildNextStateIndex(nextState);
    rejected += Math.max(0, maxTradesPerWindow - selectedStrategies.length);
    for (const strategy of selectedStrategies) {
      const capitalUsedEx = Math.min(strategy.maxRecommendedSizeEx, capitalEx * 0.08);
      const { realizedNetRoi, reason } = evaluateStrategyAtNextWindow(strategy, nextIndex, executionStyle);
      const netProfitEx = capitalUsedEx * realizedNetRoi;
      grossRoiSum += strategy.grossRoi;
      equity += netProfitEx;
      trades.push({
        strategyId: strategy.id,
        type: strategy.type,
        openedAt: state.refreshedAt,
        closedAt: nextState.refreshedAt,
        netRoi: round(realizedNetRoi),
        netProfitEx: round(netProfitEx),
        capitalUsedEx: round(capitalUsedEx),
        goldConsumed: strategy.wear.goldCost,
        outcome: realizedNetRoi > 0 ? "win" : "loss",
        reason,
      });
    }
    equityCurve.push({ time: nextState.refreshedAt, equityEx: round(equity) });
  }

  const wins = trades.filter((trade) => trade.outcome === "win").length;
  const roiValues = trades.map((trade) => trade.netRoi);
  const byType = emptyTypeStats();
  for (const type of Object.keys(byType) as StrategyType[]) {
    const typeTrades = trades.filter((trade) => trade.type === type);
    byType[type] = {
      count: typeTrades.length,
      netRoi: round(typeTrades.reduce((sum, trade) => sum + trade.netRoi, 0)),
      winRate: typeTrades.length ? round(typeTrades.filter((trade) => trade.outcome === "win").length / typeTrades.length) : 0,
    };
  }
  const failureReasons = trades
    .filter((trade) => trade.outcome !== "win")
    .reduce<Record<string, number>>((acc, trade) => {
      acc[trade.reason] = (acc[trade.reason] ?? 0) + 1;
      return acc;
    }, {});

  return {
    from,
    to,
    league: options?.league ?? DEFAULT_LEAGUE,
    capitalEx,
    totalGrossRoi: round(grossRoiSum),
    totalNetRoi: round((equity - capitalEx) / capitalEx),
    winRate: trades.length ? round(wins / trades.length) : 0,
    averageNetRoi: trades.length ? round(roiValues.reduce((sum, value) => sum + value, 0) / trades.length) : 0,
    medianNetRoi: round(median(roiValues)),
    maxDrawdown: round(maxDrawdown(equityCurve)),
    capitalUtilization: round(trades.reduce((sum, trade) => sum + trade.capitalUsedEx, 0) / (capitalEx * Math.max(1, states.length - 1))),
    goldConsumed: trades.reduce((sum, trade) => sum + trade.goldConsumed, 0),
    strategiesGenerated: trades.length,
    strategiesRejected: rejected,
    falsePositiveRateProxy: trades.length ? round(trades.filter((trade) => trade.outcome === "loss").length / trades.length) : 0,
    byType,
    equityCurve,
    failureReasons,
    trades,
  };
}

export function backtestWindowError(
  options: { from?: string; to?: string },
  labels: { from: string; to: string } = { from: "from", to: "to" },
): string | null {
  const from = options.from?.trim();
  const to = options.to?.trim();
  const fromTime = from ? Date.parse(from) : undefined;
  const toTime = to ? Date.parse(to) : undefined;

  if (from && !Number.isFinite(fromTime)) {
    return `Invalid ${labels.from}: ${from}. Use an ISO date or timestamp.`;
  }
  if (to && !Number.isFinite(toTime)) {
    return `Invalid ${labels.to}: ${to}. Use an ISO date or timestamp.`;
  }
  if (fromTime !== undefined && toTime !== undefined && fromTime > toTime) {
    return `Invalid backtest window: ${labels.from} must be before or equal to ${labels.to}.`;
  }

  return null;
}
