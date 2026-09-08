import { runBacktest } from "@/lib/simulation/backtest";
import {
  buildStrategyBenchmarkReport,
  buildStrategyBenchmarkReportFromStrategies,
  type StrategyBenchmarkReport,
} from "@/lib/strategies/benchmarks";
import type { BacktestResult, MarketState, Strategy, StrategyType } from "@/lib/types";

export type StrategyBenchmarkEvidenceOptions = {
  top?: number;
  minRoi?: number;
  minLiquidity?: number;
  includeBacktest?: boolean;
  backtest?: BacktestResult | null;
  backtestEvidenceSource?: string;
  backtestCapitalEx?: number;
  backtestScanTop?: number;
  backtestMaxTradesPerWindow?: number;
  backtestMaxTradesPerType?: number;
  minimumPersistenceWindows?: number;
  graphMaxEdges?: number;
  graphMaxOutgoing?: number;
};

export function buildStrategyBenchmarkEvidence(
  state: MarketState,
  options: StrategyBenchmarkEvidenceOptions = {},
): StrategyBenchmarkReport {
  const backtest = backtestEvidenceFor(state, options);

  return buildStrategyBenchmarkReport(state, {
    top: options.top ?? 50,
    minRoi: options.minRoi ?? 0.02,
    minLiquidity: options.minLiquidity ?? 10,
    graphMaxEdges: options.graphMaxEdges,
    graphMaxOutgoing: options.graphMaxOutgoing,
    backtest,
    backtestEvidenceSource: backtest ? options.backtestEvidenceSource ?? (backtest.trades.length ? "provided_replay" : "no_history") : undefined,
    minimumPersistenceWindows: options.minimumPersistenceWindows,
  });
}

export function buildStrategyBenchmarkEvidenceFromStrategies(
  state: MarketState,
  strategies: Strategy[],
  options: StrategyBenchmarkEvidenceOptions = {},
): StrategyBenchmarkReport {
  const backtest = backtestEvidenceFor(state, options);

  return buildStrategyBenchmarkReportFromStrategies(state, strategies, {
    backtest,
    backtestEvidenceSource: backtest ? options.backtestEvidenceSource ?? (backtest.trades.length ? "provided_replay" : "no_history") : undefined,
    minimumPersistenceWindows: options.minimumPersistenceWindows,
  });
}

function backtestEvidenceFor(
  state: MarketState,
  options: StrategyBenchmarkEvidenceOptions,
): BacktestResult | null {
  const minRoi = options.minRoi ?? 0.02;
  const minLiquidity = options.minLiquidity ?? 10;
  const includeBacktest = options.includeBacktest ?? true;

  if (options.backtest !== undefined) {
    return options.backtest;
  }

  if (!includeBacktest) {
    return null;
  }

  return runBacktest({
    league: state.league,
    capitalEx: options.backtestCapitalEx ?? 1000,
    scanTop: options.backtestScanTop ?? 50,
    minRoi,
    minLiquidity,
    maxTradesPerWindow: options.backtestMaxTradesPerWindow ?? 5,
    maxTradesPerType: options.backtestMaxTradesPerType ?? 1,
  });
}

export function strategyBenchmarkFamily(
  report: StrategyBenchmarkReport,
  type: StrategyType,
): StrategyBenchmarkReport["families"][number] | null {
  return report.families.find((family) => family.type === type) ?? null;
}
