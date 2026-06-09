import { getIngestionStatus, type IngestionStatus } from "@/lib/ingestion/status";
import { runQuantSignalBacktest } from "@/lib/quant/backtest";
import {
  buildQuantSignalReport,
  type QuantSignal,
  type QuantSignalFamily,
  type QuantSignalReport,
} from "@/lib/quant/signals";
import { runBacktest } from "@/lib/simulation/backtest";
import { runDryRun } from "@/lib/simulation/dryRun";
import { loadLatestBacktest, loadLatestStrategies, loadMarketState } from "@/lib/storage";
import type { Strategy } from "@/lib/types";

export const DASHBOARD_SIGNAL_FAMILIES: QuantSignalFamily[] = [
  "trend_momentum",
  "mean_reversion",
  "volume_expansion",
];

export function dashboardSignalAlerts(
  report: QuantSignalReport,
  families: QuantSignalFamily[] = DASHBOARD_SIGNAL_FAMILIES,
  perFamily = 3,
): QuantSignal[] {
  return families.flatMap((family) => (
    report.signals
      .filter((signal) => signal.family === family)
      .slice(0, perFamily)
  ));
}

export function dashboardSyncStatus(ingestion: Pick<IngestionStatus, "database" | "sync">): string {
  if (ingestion.sync) {
    return ingestion.sync.status;
  }
  return ingestion.database.configured ? "unknown" : "not_configured";
}

export function strategyHasExecutionEconomics(strategy: Strategy): boolean {
  return Number.isFinite(strategy.volumeMinEx) && Number.isFinite(strategy.roundingLossEx);
}

export async function getDashboardData() {
  const state = await loadMarketState(true);
  const dryRun = runDryRun(state, { top: 20, minRoi: 0.03, minLiquidity: 10 });
  const [latestStrategies, latestBacktest, ingestion] = await Promise.all([
    loadLatestStrategies(),
    loadLatestBacktest(),
    getIngestionStatus(),
  ]);
  const strategies = latestStrategies?.every(strategyHasExecutionEconomics) ? latestStrategies : dryRun.strategies;
  const backtest = latestBacktest ?? runBacktest({ league: state.league });
  const quantReport = buildQuantSignalReport(state, { top: 90 });
  const quantBacktest = runQuantSignalBacktest({ state, top: 60, horizonHours: 1, maxWindows: 8 });

  return {
    state,
    strategies: strategies.length ? strategies : dryRun.strategies,
    dryRun,
    backtest,
    ingestion,
    quantReport,
    quantBacktest,
  };
}
