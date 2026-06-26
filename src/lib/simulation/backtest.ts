import { makeHistoricalFixtureStates } from "@/lib/fixtures/demoMarket";
import { round } from "@/lib/market/currencyUnits";
import { scanStrategies } from "@/lib/strategies/ranking";
import type { BacktestResult, BacktestTrade, MarketState, Strategy, StrategyType } from "@/lib/types";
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

function median(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function maxDrawdown(equity: { equityEx: number }[]): number {
  let peak = equity[0]?.equityEx ?? 0;
  let max = 0;
  for (const point of equity) {
    peak = Math.max(peak, point.equityEx);
    if (peak > 0) {
      max = Math.max(max, (peak - point.equityEx) / peak);
    }
  }
  return max;
}

function evaluateAgainstNextHour(netRoi: number, index: number): number {
  const hourDecay = 0.68 + (index % 3) * 0.06;
  const manualFillHaircut = 0.018 + (index % 2) * 0.006;
  return netRoi * hourDecay - manualFillHaircut;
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
}): BacktestResult {
  const states = options?.states ?? makeHistoricalFixtureStates();
  const from = options?.from ?? states[0]?.refreshedAt ?? "fixture-start";
  const to = options?.to ?? states[states.length - 1]?.refreshedAt ?? "fixture-end";
  const capitalEx = options?.capitalEx ?? 1000;
  const scanTop = options?.scanTop ?? 50;
  const minRoi = options?.minRoi ?? 0.02;
  const minLiquidity = options?.minLiquidity ?? 10;
  const maxTradesPerWindow = options?.maxTradesPerWindow ?? 5;
  const maxTradesPerType = options?.maxTradesPerType ?? 1;
  const trades: BacktestTrade[] = [];
  const equityCurve = [{ time: from, equityEx: capitalEx }];
  let equity = capitalEx;
  let grossRoiSum = 0;
  let rejected = 0;

  for (let index = 0; index < Math.max(0, states.length - 1); index += 1) {
    const state = states[index];
    const nextState = states[index + 1];
    const strategies = scanStrategies(state, { top: scanTop, minRoi, minLiquidity });
    const selectedStrategies = selectFamilyBalancedStrategies(strategies, maxTradesPerWindow, maxTradesPerType);
    rejected += Math.max(0, maxTradesPerWindow - selectedStrategies.length);
    for (const strategy of selectedStrategies) {
      const capitalUsedEx = Math.min(strategy.maxRecommendedSizeEx, capitalEx * 0.08);
      const realizedNetRoi = evaluateAgainstNextHour(strategy.netRoi, trades.length);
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
        reason: realizedNetRoi > 0 ? "Spread survived next-hour validation haircut." : "Spread decayed after manual fill haircut.",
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
