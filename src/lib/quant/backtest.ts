import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { summarizeMarketAssets, type MarketAssetSummary } from "@/lib/market/browser";
import { clamp, round } from "@/lib/market/currencyUnits";
import {
  buildQuantSignalReport,
  QUANT_SIGNAL_FAMILIES,
  QUANT_SIGNAL_LABELS,
  type QuantSignal,
  type QuantSignalFamily,
  type QuantSignalLabel,
} from "@/lib/quant/signals";
import type { MarketSnapshot, MarketState, PricePoint } from "@/lib/types";

export type QuantSignalDirection = "up" | "down" | "exploratory";

export type QuantSignalBacktestTrade = {
  signalId: string;
  assetKey: string;
  assetName: string;
  category: string;
  family: QuantSignalFamily;
  label: QuantSignalLabel;
  direction: QuantSignalDirection;
  openedAt: string;
  closedAt: string;
  horizonHours: number;
  observedHorizonHours: number;
  openPriceEx: number;
  closePriceEx: number;
  realizedReturn: number;
  directionAdjustedReturn: number;
  score: number;
  confidence: number;
  liquidityImpactProxy: number;
  outcome: "win" | "loss";
  reason: string;
};

export type QuantSignalBacktestStats = {
  count: number;
  winRate: number;
  averageReturn: number;
  medianReturn: number;
  falsePositiveRateProxy: number;
  liquidityImpactProxy: number;
};

export type QuantSignalBacktestObservedHorizon = {
  min: number;
  median: number;
  max: number;
};

export type QuantSignalBacktestReport = {
  generatedAt: string;
  from: string;
  to: string;
  league: string;
  realm: string;
  horizonHours: number;
  observedHorizonHours: QuantSignalBacktestObservedHorizon;
  windowCount: number;
  signalsEvaluated: number;
  winRate: number;
  averageReturn: number;
  medianReturn: number;
  maxDrawdown: number;
  turnover: number;
  liquidityImpactProxy: number;
  falsePositiveRateProxy: number;
  byFamily: Record<QuantSignalFamily, QuantSignalBacktestStats>;
  byLabel: Record<QuantSignalLabel, QuantSignalBacktestStats>;
  byCategory: Record<string, QuantSignalBacktestStats>;
  equityCurve: { time: string; equity: number }[];
  trades: QuantSignalBacktestTrade[];
  notes: string[];
};

function median(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function maxDrawdown(equity: { equity: number }[]): number {
  let peak = equity[0]?.equity ?? 0;
  let drawdown = 0;
  for (const point of equity) {
    peak = Math.max(peak, point.equity);
    if (peak > 0) {
      drawdown = Math.max(drawdown, (peak - point.equity) / peak);
    }
  }
  return drawdown;
}

function pctChange(current: number, prior: number): number {
  return prior > 0 ? (current - prior) / prior : 0;
}

function pricePointKey(point: Pick<PricePoint, "time">): string {
  return point.time;
}

function snapshotPriceTimeline(snapshot: MarketSnapshot): PricePoint[] {
  const byTime = new Map<string, PricePoint>();
  for (const point of snapshot.history ?? []) {
    if (Number.isFinite(point.priceEx) && point.priceEx > 0) {
      byTime.set(pricePointKey(point), point);
    }
  }
  if (Number.isFinite(snapshot.priceEx) && snapshot.priceEx > 0) {
    byTime.set(snapshot.capturedAt, {
      time: snapshot.capturedAt,
      priceEx: snapshot.priceEx,
      quantity: snapshot.supply,
    });
  }
  return [...byTime.values()].sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
}

function historyThrough(points: PricePoint[], time: string): PricePoint[] {
  const cutoff = Date.parse(time);
  return points.filter((point) => Date.parse(point.time) <= cutoff);
}

function cloneSnapshotAt(snapshot: MarketSnapshot, timeline: PricePoint[], time: string): MarketSnapshot | null {
  const history = historyThrough(timeline, time);
  const latest = history[history.length - 1];
  if (!latest) {
    return null;
  }
  const quantity = latest.quantity ?? snapshot.supply;
  return {
    ...snapshot,
    capturedAt: time,
    priceEx: latest.priceEx,
    priceDiv: snapshot.priceDiv && snapshot.priceEx > 0 ? (snapshot.priceDiv / snapshot.priceEx) * latest.priceEx : snapshot.priceDiv,
    priceChaos: snapshot.priceChaos && snapshot.priceEx > 0 ? (snapshot.priceChaos / snapshot.priceEx) * latest.priceEx : snapshot.priceChaos,
    volume24h: quantity ? quantity * latest.priceEx : snapshot.volume24h,
    supply: quantity,
    demand: quantity ? Math.round(quantity * 0.72) : snapshot.demand,
    sourcePriceFields: {
      ...snapshot.sourcePriceFields,
      CurrentPrice: latest.priceEx,
      CurrentQuantity: quantity ?? snapshot.sourcePriceFields.CurrentQuantity ?? null,
    },
    history,
  };
}

export function buildQuantBacktestStatesFromMarketState(
  state: MarketState,
  options: { maxWindows?: number } = {},
): MarketState[] {
  const timelines = state.snapshots.map((snapshot) => ({
    snapshot,
    timeline: snapshotPriceTimeline(snapshot),
  }));
  const allTimes = [...new Set(timelines.flatMap((item) => item.timeline.map((point) => point.time)))]
    .sort((a, b) => Date.parse(a) - Date.parse(b));
  const maxWindows = Math.max(2, Math.floor(options.maxWindows ?? 12));
  const selectedTimes = allTimes.slice(-maxWindows);

  return selectedTimes
    .map((time) => {
      const snapshots = timelines
        .map((item) => cloneSnapshotAt(item.snapshot, item.timeline, time))
        .filter((snapshot): snapshot is MarketSnapshot => snapshot !== null);
      return {
        ...state,
        refreshedAt: time,
        sourceHealth: state.sourceHealth.map((source) => ({
          ...source,
          lastCheckedAt: time,
          lastSuccessAt: source.lastSuccessAt ? time : undefined,
        })),
        snapshots,
        exchangeEdges: state.exchangeEdges.map((edge) => ({ ...edge, capturedAt: time })),
      };
    })
    .filter((candidate) => candidate.snapshots.length > 0);
}

function assetLookup(assets: MarketAssetSummary[]): Map<string, MarketAssetSummary> {
  return new Map(assets.map((asset) => [asset.assetKey, asset]));
}

function fallbackAsset(
  assets: MarketAssetSummary[],
  signal: Pick<QuantSignal, "assetKey" | "assetName" | "category">,
): MarketAssetSummary | undefined {
  return assetLookup(assets).get(signal.assetKey)
    ?? assets.find((asset) => asset.assetName === signal.assetName && asset.category === signal.category);
}

function signalDirection(label: QuantSignalLabel): QuantSignalDirection {
  if (label === "Avoid / Distribution Risk") {
    return "down";
  }
  if (label === "Experimental") {
    return "exploratory";
  }
  return "up";
}

function directionAdjustedReturn(realizedReturn: number, direction: QuantSignalDirection): number {
  if (direction === "down") {
    return -realizedReturn;
  }
  if (direction === "exploratory") {
    return Math.abs(realizedReturn);
  }
  return realizedReturn;
}

function liquidityImpactProxy(asset: MarketAssetSummary, signal: QuantSignal): number {
  const liquidityBase = Math.log10(Math.max(10, asset.volume24h ?? asset.supply ?? 0));
  const thinMarketPenalty = liquidityBase > 0 ? 0.72 / liquidityBase : 0.72;
  const confidencePenalty = (1 - signal.confidence) * 0.35;
  return round(clamp(thinMarketPenalty + confidencePenalty, 0, 1), 4);
}

function outcomeReason(direction: QuantSignalDirection, realizedReturn: number, adjustedReturn: number): string {
  if (direction === "exploratory") {
    return adjustedReturn > 0.01 ? "Experimental signal captured a material move." : "Experimental signal did not clear the material-move threshold.";
  }
  if (direction === "down") {
    return realizedReturn < 0 ? "Distribution-risk label was followed by a lower price." : "Distribution-risk label was not followed by a lower price.";
  }
  return realizedReturn > 0 ? "Positive label was followed by a higher price." : "Positive label was not followed by a higher price.";
}

function statsFor(trades: QuantSignalBacktestTrade[]): QuantSignalBacktestStats {
  const returns = trades.map((trade) => trade.directionAdjustedReturn);
  return {
    count: trades.length,
    winRate: trades.length ? round(trades.filter((trade) => trade.outcome === "win").length / trades.length) : 0,
    averageReturn: trades.length ? round(returns.reduce((sum, value) => sum + value, 0) / trades.length) : 0,
    medianReturn: round(median(returns)),
    falsePositiveRateProxy: trades.length ? round(trades.filter((trade) => trade.outcome === "loss").length / trades.length) : 0,
    liquidityImpactProxy: trades.length ? round(trades.reduce((sum, trade) => sum + trade.liquidityImpactProxy, 0) / trades.length) : 0,
  };
}

function elapsedHours(from: string, to: string): number {
  return round((Date.parse(to) - Date.parse(from)) / (60 * 60 * 1000));
}

function observedHorizonStats(trades: QuantSignalBacktestTrade[]): QuantSignalBacktestObservedHorizon {
  const values = trades.map((trade) => trade.observedHorizonHours);
  if (values.length === 0) {
    return { min: 0, median: 0, max: 0 };
  }
  return {
    min: round(Math.min(...values)),
    median: round(median(values)),
    max: round(Math.max(...values)),
  };
}

function groupedStats<T extends string>(
  trades: QuantSignalBacktestTrade[],
  keys: readonly T[],
  getKey: (trade: QuantSignalBacktestTrade) => T,
): Record<T, QuantSignalBacktestStats> {
  return Object.fromEntries(keys.map((key) => [key, statsFor(trades.filter((trade) => getKey(trade) === key))])) as Record<T, QuantSignalBacktestStats>;
}

function categoryStats(trades: QuantSignalBacktestTrade[]): Record<string, QuantSignalBacktestStats> {
  const categories = [...new Set(trades.map((trade) => trade.category))].sort();
  return Object.fromEntries(categories.map((category) => [category, statsFor(trades.filter((trade) => trade.category === category))]));
}

function closeIndexFor(states: MarketState[], openIndex: number, horizonHours: number): number | null {
  const targetTime = Date.parse(states[openIndex].refreshedAt) + horizonHours * 60 * 60 * 1000;
  const targetIndex = states.findIndex((state, index) => index > openIndex && Date.parse(state.refreshedAt) >= targetTime);
  return targetIndex === -1 ? null : targetIndex;
}

export function runQuantSignalBacktest(options: {
  state?: MarketState;
  states?: MarketState[];
  horizonHours?: number;
  top?: number;
  category?: string;
  family?: QuantSignalFamily;
  label?: QuantSignalLabel;
  maxWindows?: number;
  assetLimit?: number;
} = {}): QuantSignalBacktestReport {
  const states = [...(options.states ?? buildQuantBacktestStatesFromMarketState(options.state ?? fixtureMarketState, {
    maxWindows: options.maxWindows,
  }))].sort((a, b) => Date.parse(a.refreshedAt) - Date.parse(b.refreshedAt));
  const horizonHours = Math.max(1, Math.floor(options.horizonHours ?? 1));
  const trades: QuantSignalBacktestTrade[] = [];
  const equityCurve: { time: string; equity: number }[] = [{ time: states[0]?.refreshedAt ?? "fixture-start", equity: 1 }];
  const turnoverSamples: number[] = [];
  let previousSignalIds = new Set<string>();
  let equity = 1;
  let evaluatedWindows = 0;

  for (let index = 0; index < Math.max(0, states.length - 1); index += 1) {
    const openState = states[index];
    const closeIndex = closeIndexFor(states, index, horizonHours);
    if (closeIndex === null) {
      continue;
    }
    const closeState = states[closeIndex];
    evaluatedWindows += 1;
    const requestedTop = options.top ?? 80;
    const report = buildQuantSignalReport(openState, {
      top: options.family ? requestedTop * QUANT_SIGNAL_FAMILIES.length : requestedTop,
      category: options.category,
      label: options.label,
      assetLimit: options.assetLimit,
    });
    const signals = options.family
      ? report.signals.filter((signal) => signal.family === options.family)
      : report.signals.slice(0, requestedTop);
    const selectedSignals = signals.slice(0, requestedTop);
    const currentSignalIds = new Set(selectedSignals.map((signal) => signal.id));
    if (previousSignalIds.size > 0 && currentSignalIds.size > 0) {
      const newSignals = [...currentSignalIds].filter((id) => !previousSignalIds.has(id)).length;
      turnoverSamples.push(newSignals / currentSignalIds.size);
    }
    previousSignalIds = currentSignalIds;

    const openAssets = summarizeMarketAssets(openState);
    const closeAssets = summarizeMarketAssets(closeState);
    const windowTrades: QuantSignalBacktestTrade[] = [];

    for (const signal of selectedSignals) {
      const openAsset = fallbackAsset(openAssets, signal);
      const closeAsset = fallbackAsset(closeAssets, signal);
      if (!openAsset || !closeAsset || openAsset.priceEx <= 0 || closeAsset.priceEx <= 0) {
        continue;
      }
      const realizedReturn = pctChange(closeAsset.priceEx, openAsset.priceEx);
      const direction = signalDirection(signal.label);
      const adjustedReturn = directionAdjustedReturn(realizedReturn, direction);
      const outcome = direction === "exploratory"
        ? adjustedReturn > 0.01 ? "win" : "loss"
        : adjustedReturn > 0 ? "win" : "loss";
      const observedHorizonHours = elapsedHours(openState.refreshedAt, closeState.refreshedAt);
      const trade: QuantSignalBacktestTrade = {
        signalId: signal.id,
        assetKey: signal.assetKey,
        assetName: signal.assetName,
        category: signal.category,
        family: signal.family,
        label: signal.label,
        direction,
        openedAt: openState.refreshedAt,
        closedAt: closeState.refreshedAt,
        horizonHours,
        observedHorizonHours,
        openPriceEx: round(openAsset.priceEx),
        closePriceEx: round(closeAsset.priceEx),
        realizedReturn: round(realizedReturn),
        directionAdjustedReturn: round(adjustedReturn),
        score: signal.score,
        confidence: signal.confidence,
        liquidityImpactProxy: liquidityImpactProxy(openAsset, signal),
        outcome,
        reason: outcomeReason(direction, realizedReturn, adjustedReturn),
      };
      trades.push(trade);
      windowTrades.push(trade);
    }

    if (windowTrades.length > 0) {
      const periodReturn = windowTrades.reduce((sum, trade) => sum + trade.directionAdjustedReturn, 0) / windowTrades.length;
      equity *= Math.max(0.05, 1 + periodReturn);
    }
    equityCurve.push({ time: closeState.refreshedAt, equity: round(equity) });
  }

  const baseStats = statsFor(trades);
  const observedHorizonHours = observedHorizonStats(trades);
  const notes = [
    "Signals are generated from history available at T and evaluated against later prices.",
    "Average return is direction-adjusted: Avoid labels win when the asset falls.",
    "Backtest uses cache-derived history until Postgres quant_signal_runs are available.",
  ];
  if (observedHorizonHours.max > horizonHours) {
    notes.push(`Observed close horizons ranged from ${observedHorizonHours.min}h to ${observedHorizonHours.max}h because cache windows are sparse.`);
  }

  return {
    generatedAt: new Date().toISOString(),
    from: states[0]?.refreshedAt ?? "fixture-start",
    to: states[states.length - 1]?.refreshedAt ?? "fixture-end",
    league: states[0]?.league ?? fixtureMarketState.league,
    realm: states[0]?.realm ?? fixtureMarketState.realm,
    horizonHours,
    observedHorizonHours,
    windowCount: evaluatedWindows,
    signalsEvaluated: trades.length,
    winRate: baseStats.winRate,
    averageReturn: baseStats.averageReturn,
    medianReturn: baseStats.medianReturn,
    maxDrawdown: round(maxDrawdown(equityCurve)),
    turnover: turnoverSamples.length ? round(turnoverSamples.reduce((sum, value) => sum + value, 0) / turnoverSamples.length) : 0,
    liquidityImpactProxy: baseStats.liquidityImpactProxy,
    falsePositiveRateProxy: baseStats.falsePositiveRateProxy,
    byFamily: groupedStats(trades, QUANT_SIGNAL_FAMILIES, (trade) => trade.family),
    byLabel: groupedStats(trades, QUANT_SIGNAL_LABELS, (trade) => trade.label),
    byCategory: categoryStats(trades),
    equityCurve,
    trades,
    notes,
  };
}
