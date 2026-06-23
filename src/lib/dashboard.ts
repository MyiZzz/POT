import { getIngestionStatus, type IngestionStatus } from "@/lib/ingestion/status";
import { runQuantSignalBacktest } from "@/lib/quant/backtest";
import type { QuantSignalBacktestReport } from "@/lib/quant/backtest";
import { QUANT_SIGNAL_FILTER_PRESETS, type QuantSignalFilterPreset } from "@/lib/quant/view";
import {
  buildQuantSignalReport,
  QUANT_SIGNAL_FAMILIES,
  QUANT_SIGNAL_LABELS,
  type QuantSignal,
  type QuantSignalFamily,
  type QuantSignalLabel,
  type QuantSignalReport,
} from "@/lib/quant/signals";
import { runBacktest } from "@/lib/simulation/backtest";
import { buildDryRunEvidence, runDryRun } from "@/lib/simulation/dryRun";
import { loadLatestBacktest, loadLatestStrategies, loadMarketState } from "@/lib/storage";
import type { Strategy } from "@/lib/types";

export type DashboardIngestionRunSummary = {
  target: "remote" | "local";
  runId: string;
  mode: string;
  sourceId: string | null;
  startedAt: string;
  finishedAt: string | null;
  status: string;
  rowsInserted: number;
  rowsUpdated: number;
  errorMessages: string[];
};

export type DashboardIngestionErrorSummary = {
  latestRuns: DashboardIngestionRunSummary[];
  errorCount: number;
  failedRunCount: number;
  errors: string[];
};

export const DASHBOARD_SIGNAL_FAMILIES: QuantSignalFamily[] = [...QUANT_SIGNAL_FAMILIES];

export const DASHBOARD_LEADER_LABELS: QuantSignalLabel[] = [
  "Accumulate Candidate",
  "Watch",
  "Avoid / Distribution Risk",
];

export const DASHBOARD_QUANT_ASSET_LIMIT = 60;
export const DASHBOARD_QUANT_SIGNAL_TOP = 90;
export const DASHBOARD_QUANT_BACKTEST_TOP = 12;
export const DASHBOARD_QUANT_BACKTEST_MAX_WINDOWS = 2;
export const DASHBOARD_QUANT_CATEGORY_TOP = 5;

export type DashboardSignalLeaderGroup = {
  label: QuantSignalLabel;
  total: number;
  signals: QuantSignal[];
};

export type DashboardQuantReplayFamily = {
  family: QuantSignalFamily;
  count: number;
  winRate: number;
  averageReturn: number;
  falsePositiveRateProxy: number;
  liquidityImpactProxy: number;
};

export type DashboardQuantReplayCategory = {
  category: string;
  count: number;
  winRate: number;
  averageReturn: number;
  falsePositiveRateProxy: number;
};

export type DashboardQuantReplayLabel = {
  label: QuantSignalLabel;
  count: number;
  winRate: number;
  averageReturn: number;
  falsePositiveRateProxy: number;
  liquidityImpactProxy: number;
};

export type DashboardQuantPresetHandoff = QuantSignalFilterPreset;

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

export function dashboardQuantReplayFamilies(
  report: QuantSignalBacktestReport,
  families: QuantSignalFamily[] = DASHBOARD_SIGNAL_FAMILIES,
): DashboardQuantReplayFamily[] {
  return families.map((family) => {
    const stats = report.byFamily[family];
    return {
      family,
      count: stats.count,
      winRate: stats.winRate,
      averageReturn: stats.averageReturn,
      falsePositiveRateProxy: stats.falsePositiveRateProxy,
      liquidityImpactProxy: stats.liquidityImpactProxy,
    };
  });
}

export function dashboardQuantFamilyHref(path: "/quant" | "/backtest", family: QuantSignalFamily): string {
  const params = new URLSearchParams();
  params.set("family", family);
  if (path === "/backtest") {
    params.set("runType", "quant-backtest");
  }
  return `${path}?${params.toString()}`;
}

export function dashboardQuantReplayCategories(
  report: QuantSignalBacktestReport,
  limit = DASHBOARD_QUANT_CATEGORY_TOP,
): DashboardQuantReplayCategory[] {
  return Object.entries(report.byCategory)
    .map(([category, stats]) => ({
      category,
      count: stats.count,
      winRate: stats.winRate,
      averageReturn: stats.averageReturn,
      falsePositiveRateProxy: stats.falsePositiveRateProxy,
    }))
    .filter((row) => row.count > 0)
    .sort((a, b) => (
      b.count - a.count ||
      b.averageReturn - a.averageReturn ||
      a.category.localeCompare(b.category)
    ))
    .slice(0, Math.max(0, Math.floor(limit)));
}

export function dashboardQuantReplayLabels(
  report: QuantSignalBacktestReport,
  labels: QuantSignalLabel[] = QUANT_SIGNAL_LABELS,
): DashboardQuantReplayLabel[] {
  return labels.map((label) => {
    const stats = report.byLabel[label];
    return {
      label,
      count: stats.count,
      winRate: stats.winRate,
      averageReturn: stats.averageReturn,
      falsePositiveRateProxy: stats.falsePositiveRateProxy,
      liquidityImpactProxy: stats.liquidityImpactProxy,
    };
  });
}

export function dashboardQuantCategoryHref(path: "/quant" | "/backtest", category: string): string {
  const params = new URLSearchParams();
  params.set("category", category);
  if (path === "/backtest") {
    params.set("runType", "quant-backtest");
  }
  return `${path}?${params.toString()}`;
}

export function dashboardQuantLabelHref(path: "/quant" | "/backtest", label: QuantSignalLabel): string {
  const params = new URLSearchParams();
  params.set("label", label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, ""));
  if (path === "/backtest") {
    params.set("runType", "quant-backtest");
  }
  return `${path}?${params.toString()}`;
}

export function dashboardQuantPresetHandoffs(): DashboardQuantPresetHandoff[] {
  return QUANT_SIGNAL_FILTER_PRESETS;
}

export function dashboardQuantPresetHref(path: "/quant" | "/backtest", presetId: DashboardQuantPresetHandoff["id"]): string {
  const params = new URLSearchParams();
  params.set("preset", presetId);
  if (path === "/backtest") {
    params.set("runType", "quant-backtest");
  }
  return `${path}?${params.toString()}`;
}

export function dashboardSyncStatus(ingestion: Pick<IngestionStatus, "database" | "sync">): string {
  if (ingestion.sync) {
    return ingestion.sync.status;
  }
  return ingestion.database.configured ? "unknown" : "not_configured";
}

export function dashboardLatestIngestionRuns(
  ingestion: Pick<IngestionStatus, "databaseTargets">,
): DashboardIngestionRunSummary[] {
  return ([
    ["remote", ingestion.databaseTargets.remote.overview?.latestIngestionRun],
    ["local", ingestion.databaseTargets.local.overview?.latestIngestionRun],
  ] as const)
    .flatMap(([target, run]) => run ? [{
      target,
      runId: run.runId,
      mode: run.mode,
      sourceId: run.sourceId,
      startedAt: run.startedAt,
      finishedAt: run.finishedAt,
      status: run.status,
      rowsInserted: run.rowsInserted,
      rowsUpdated: run.rowsUpdated,
      errorMessages: run.errorMessages,
    }] : []);
}

export function dashboardIngestionErrorSummary(
  ingestion: Pick<IngestionStatus, "databaseTargets">,
): DashboardIngestionErrorSummary {
  const latestRuns = dashboardLatestIngestionRuns(ingestion);
  const failedRunCount = latestRuns.filter((run) => run.status !== "ok").length;
  const errors = latestRuns.flatMap((run) =>
    run.errorMessages.map((message) => `${run.target}: ${message}`),
  );
  return {
    latestRuns,
    errorCount: errors.length,
    failedRunCount,
    errors,
  };
}

export function strategyHasExecutionEconomics(strategy: Strategy): boolean {
  return Number.isFinite(strategy.volumeMinEx)
    && Number.isFinite(strategy.roundingLossEx)
    && Number.isFinite(strategy.spreadPersistence);
}

export async function getDashboardData() {
  const statePromise = loadMarketState(true);
  const latestStrategiesPromise = loadLatestStrategies();
  const latestBacktestPromise = loadLatestBacktest();
  const ingestionPromise = getIngestionStatus({
    cacheState: statePromise,
    latestStrategies: latestStrategiesPromise,
    latestBacktest: latestBacktestPromise,
  });
  const [state, latestStrategies, latestBacktest, ingestion] = await Promise.all([
    statePromise,
    latestStrategiesPromise,
    latestBacktestPromise,
    ingestionPromise,
  ]);
  const cachedStrategies = latestStrategies?.length && latestStrategies.every(strategyHasExecutionEconomics)
    ? latestStrategies
    : null;
  const dryRun = cachedStrategies
    ? buildDryRunEvidence(state, cachedStrategies)
    : runDryRun(state, { top: 20, minRoi: 0.03, minLiquidity: 10 });
  const strategies = cachedStrategies ?? dryRun.strategies;
  const backtest = latestBacktest ?? runBacktest({ league: state.league });
  const quantReport = buildQuantSignalReport(state, {
    top: DASHBOARD_QUANT_SIGNAL_TOP,
    assetLimit: DASHBOARD_QUANT_ASSET_LIMIT,
  });
  const quantBacktest = runQuantSignalBacktest({
    state,
    top: DASHBOARD_QUANT_BACKTEST_TOP,
    horizonHours: 1,
    maxWindows: DASHBOARD_QUANT_BACKTEST_MAX_WINDOWS,
    assetLimit: DASHBOARD_QUANT_ASSET_LIMIT,
  });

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
