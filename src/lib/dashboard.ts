import { getIngestionStatus, type IngestionStatus } from "@/lib/ingestion/status";
import { runQuantSignalBacktest } from "@/lib/quant/backtest";
import {
  buildQuantSignalReport,
  type QuantSignal,
  type QuantSignalFamily,
  type QuantSignalLabel,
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

export const DASHBOARD_LEADER_LABELS: QuantSignalLabel[] = [
  "Accumulate Candidate",
  "Watch",
  "Avoid / Distribution Risk",
];

export type DashboardSignalLeaderGroup = {
  label: QuantSignalLabel;
  total: number;
  signals: QuantSignal[];
};

function dashboardLeaderScoreDelta(a: QuantSignal, b: QuantSignal): number {
  if (a.label === "Avoid / Distribution Risk" && b.label === "Avoid / Distribution Risk") {
    return a.score - b.score;
  }
  return b.score - a.score;
}

export function dashboardSignalLeaders(
  report: QuantSignalReport,
  labels: QuantSignalLabel[] = DASHBOARD_LEADER_LABELS,
  perLabel = 3,
): DashboardSignalLeaderGroup[] {
  const limit = Math.max(0, Math.floor(Number.isFinite(perLabel) ? perLabel : 3));
  return labels.map((label) => ({
    label,
    total: report.byLabel[label] ?? 0,
    signals: report.signals
      .filter((signal) => signal.label === label)
      .sort((a, b) => (
        dashboardLeaderScoreDelta(a, b) ||
        b.confidence - a.confidence ||
        a.assetName.localeCompare(b.assetName)
      ))
      .slice(0, limit),
  }));
}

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
