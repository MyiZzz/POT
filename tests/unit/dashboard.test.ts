import { describe, expect, it } from "vitest";
import {
  DASHBOARD_LEADER_LABELS,
  DASHBOARD_QUANT_ASSET_LIMIT,
  DASHBOARD_QUANT_BACKTEST_MAX_WINDOWS,
  DASHBOARD_QUANT_BACKTEST_TOP,
  DASHBOARD_QUANT_CATEGORY_TOP,
  DASHBOARD_QUANT_SIGNAL_TOP,
  DASHBOARD_SIGNAL_FAMILIES,
  dashboardIngestionErrorSummary,
  dashboardLatestIngestionRuns,
  dashboardQuantCategoryHref,
  dashboardQuantFamilyHref,
  dashboardQuantLabelHref,
  dashboardQuantPresetHandoffs,
  dashboardQuantPresetHref,
  dashboardQuantReplayCategories,
  dashboardQuantReplayFamilies,
  dashboardQuantReplayLabels,
  dashboardSignalAlerts,
  dashboardSignalLeaders,
  dashboardSyncStatus,
  strategyHasExecutionEconomics,
} from "@/lib/dashboard";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import {
  buildQuantSignalReport,
  QUANT_SIGNAL_FAMILIES,
  QUANT_SIGNAL_LABELS,
  type QuantSignal,
  type QuantSignalFamily,
  type QuantSignalLabel,
  type QuantSignalReport,
} from "@/lib/quant/signals";
import type { IngestionStatus } from "@/lib/ingestion/status";
import { runDryRun } from "@/lib/simulation/dryRun";
import { runQuantSignalBacktest } from "@/lib/quant/backtest";
import type { Strategy } from "@/lib/types";

const unknownRowDeltaDirections: NonNullable<IngestionStatus["sync"]>["rowDeltaDirections"] = {
  marketSnapshots: "unknown",
  exchangePairs: "unknown",
  itemHistory: "unknown",
  dailyMarketStats: "unknown",
  rawSamples: "unknown",
  sourceHealth: "unknown",
};

function ingestionStatusSlice(value: {
  configured: boolean;
  syncStatus?: NonNullable<IngestionStatus["sync"]>["status"];
}): Pick<IngestionStatus, "database" | "cron" | "sync"> {
  return {
    database: {
      configured: value.configured,
      connected: false,
      migrationsApplied: 0,
      migrationsPending: 1,
      overview: null,
    },
    cron: {
      route: "/api/cron/refresh",
      schedule: "0 * * * *",
      targetSchedule: "0 * * * *",
      scheduleMatchesTarget: true,
      fallbackScheduler: {
        provider: "github_actions",
        workflowPath: ".github/workflows/refresh-market-cache.yml",
        schedule: "7 * * * *",
        hourly: true,
        route: "/api/cron/refresh",
        persistRequired: false,
        requiredSecrets: ["CRON_SECRET", "REFRESH_URL"],
        notes: [],
      },
      protected: false,
      secretConfigured: false,
      secretEnvVars: ["CRON_SECRET", "POE2ARB_REFRESH_SECRET"],
      databaseEnvVar: "DATABASE_URL",
      databaseConfigured: value.configured,
      databaseConnected: false,
      migrationsPending: 1,
      productionReady: false,
      missingRequirements: [],
      actionItems: [],
      notes: [],
    },
    sync: value.syncStatus
      ? {
          status: value.syncStatus,
          localLatestSnapshotHour: null,
          remoteLatestSnapshotHour: null,
          latestSnapshotDeltaMinutes: null,
          localLatestSnapshotHash: null,
          remoteLatestSnapshotHash: null,
          latestSnapshotHashMatches: null,
          rowDeltas: {
            marketSnapshots: null,
            exchangePairs: null,
            itemHistory: null,
            dailyMarketStats: null,
            rawSamples: null,
            sourceHealth: null,
          },
          rowDeltaDirections: unknownRowDeltaDirections,
          missingTables: [],
          notes: [],
          actionItems: [],
        }
      : null,
  };
}

function ingestionRunStatusSlice(): Pick<IngestionStatus, "databaseTargets"> {
  return {
    databaseTargets: {
      remote: {
        configured: true,
        connected: true,
        migrationsApplied: 2,
        migrationsPending: 0,
        overview: {
          tableCount: 18,
          missingTables: [],
          marketSnapshotRows: 10,
          exchangePairRows: 20,
          itemHistoryRows: 30,
          dailyMarketStatRows: 40,
          rawSampleRows: 5,
          sourceHealthRows: 3,
          strategyRunRows: 2,
          strategyRows: 12,
          quantSignalRunRows: 3,
          quantSignalRows: 36,
          backtestRunRows: 4,
          backtestTradeRows: 48,
          latestSnapshotHour: "2026-06-12T00:00:00.000Z",
          latestSnapshotHash: "remote-hash",
          latestIngestionRun: {
            runId: "cron:poe2scout:2026-06-12T00:00:00.000Z",
            mode: "cron",
            sourceId: "poe2scout",
            startedAt: "2026-06-12T00:00:00.000Z",
            finishedAt: "2026-06-12T00:01:00.000Z",
            status: "failed",
            rowsInserted: 2,
            rowsUpdated: 1,
            errorMessages: ["market snapshot upsert failed"],
            notes: null,
          },
        },
      },
      local: {
        configured: true,
        connected: true,
        migrationsApplied: 2,
        migrationsPending: 0,
        overview: {
          tableCount: 18,
          missingTables: [],
          marketSnapshotRows: 8,
          exchangePairRows: 16,
          itemHistoryRows: 24,
          dailyMarketStatRows: 32,
          rawSampleRows: 4,
          sourceHealthRows: 3,
          strategyRunRows: 1,
          strategyRows: 8,
          quantSignalRunRows: 2,
          quantSignalRows: 24,
          backtestRunRows: 3,
          backtestTradeRows: 32,
          latestSnapshotHour: "2026-06-12T00:00:00.000Z",
          latestSnapshotHash: "local-hash",
          latestIngestionRun: {
            runId: "manual:poe2scout:2026-06-12T00:00:00.000Z",
            mode: "manual",
            sourceId: "poe2scout",
            startedAt: "2026-06-12T00:00:00.000Z",
            finishedAt: "2026-06-12T00:01:00.000Z",
            status: "ok",
            rowsInserted: 8,
            rowsUpdated: 4,
            errorMessages: [],
            notes: null,
          },
        },
      },
    },
  };
}

function countsRecord<T extends string>(keys: readonly T[], values: T[]): Record<T, number> {
  return Object.fromEntries(keys.map((key) => [key, values.filter((value) => value === key).length])) as Record<T, number>;
}

function testSignal(value: {
  id: string;
  label: QuantSignalLabel;
  score: number;
  confidence?: number;
  family?: QuantSignalFamily;
}): QuantSignal {
  return {
    id: value.id,
    assetKey: value.id,
    assetName: value.id,
    category: "Currency",
    family: value.family ?? "trend_momentum",
    label: value.label,
    score: value.score,
    confidence: value.confidence ?? 0.7,
    generatedAt: "2026-06-12T00:00:00.000Z",
    horizon: "medium",
    metrics: {},
    reasons: [`${value.id} reason`],
  };
}

function testReport(signals: QuantSignal[]): QuantSignalReport {
  return {
    generatedAt: "2026-06-12T00:00:00.000Z",
    league: "Mercenaries",
    realm: "pc",
    signals,
    byLabel: countsRecord(QUANT_SIGNAL_LABELS, signals.map((signal) => signal.label)),
    byFamily: countsRecord(QUANT_SIGNAL_FAMILIES, signals.map((signal) => signal.family)),
    notes: [],
  };
}

describe("dashboard summaries", () => {
  it("selects dashboard quant alerts from the required mover families", () => {
    const report = buildQuantSignalReport(fixtureMarketState, { top: 90 });
    const alerts = dashboardSignalAlerts(report);

    expect(DASHBOARD_SIGNAL_FAMILIES).toEqual(QUANT_SIGNAL_FAMILIES);
    expect(DASHBOARD_SIGNAL_FAMILIES).toEqual(expect.arrayContaining([
      "relative_strength",
      "volatility_breakout",
      "season_phase",
      "cross_source_disagreement",
    ]));
    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts.every((signal) => DASHBOARD_SIGNAL_FAMILIES.includes(signal.family))).toBe(true);
    for (const family of DASHBOARD_SIGNAL_FAMILIES) {
      expect(alerts.filter((signal) => signal.family === family).length).toBeLessThanOrEqual(3);
    }
  });

  it("groups dashboard quant leaders by actionable labels", () => {
    const report = buildQuantSignalReport(fixtureMarketState, { top: DASHBOARD_QUANT_SIGNAL_TOP });
    const leaders = dashboardSignalLeaders(report);

    expect(leaders.map((group) => group.label)).toEqual(DASHBOARD_LEADER_LABELS);
    expect(leaders.every((group) => group.signals.every((signal) => signal.label === group.label))).toBe(true);
    expect(leaders.every((group) => group.signals.length <= 3)).toBe(true);
  });

  it("keeps dashboard quant replay bounded for first-screen rendering", () => {
    const report = runQuantSignalBacktest({
      state: fixtureMarketState,
      top: DASHBOARD_QUANT_BACKTEST_TOP,
      maxWindows: DASHBOARD_QUANT_BACKTEST_MAX_WINDOWS,
      assetLimit: DASHBOARD_QUANT_ASSET_LIMIT,
    });

    expect(DASHBOARD_QUANT_ASSET_LIMIT).toBeLessThanOrEqual(60);
    expect(DASHBOARD_QUANT_BACKTEST_TOP).toBeLessThanOrEqual(12);
    expect(DASHBOARD_QUANT_BACKTEST_MAX_WINDOWS).toBeLessThanOrEqual(2);
    expect(report.windowCount).toBeLessThanOrEqual(DASHBOARD_QUANT_BACKTEST_MAX_WINDOWS);
    expect(report.trades.length).toBeGreaterThan(0);
  });

  it("summarizes quant replay performance by dashboard signal family", () => {
    const report = runQuantSignalBacktest({
      state: fixtureMarketState,
      top: DASHBOARD_QUANT_BACKTEST_TOP,
      maxWindows: DASHBOARD_QUANT_BACKTEST_MAX_WINDOWS,
      assetLimit: DASHBOARD_QUANT_ASSET_LIMIT,
    });
    const families = dashboardQuantReplayFamilies(report);

    expect(families.map((row) => row.family)).toEqual(DASHBOARD_SIGNAL_FAMILIES);
    expect(families.map((row) => row.family)).toEqual(QUANT_SIGNAL_FAMILIES);
    expect(families.every((row) => Number.isFinite(row.count))).toBe(true);
    expect(families.every((row) => Number.isFinite(row.winRate))).toBe(true);
    expect(families.every((row) => Number.isFinite(row.averageReturn))).toBe(true);
    expect(families.every((row) => Number.isFinite(row.falsePositiveRateProxy))).toBe(true);
    expect(families.every((row) => Number.isFinite(row.liquidityImpactProxy))).toBe(true);
  });

  it("summarizes quant replay performance by signal label bucket", () => {
    const report = runQuantSignalBacktest({
      state: fixtureMarketState,
      top: DASHBOARD_QUANT_BACKTEST_TOP,
      maxWindows: DASHBOARD_QUANT_BACKTEST_MAX_WINDOWS,
      assetLimit: DASHBOARD_QUANT_ASSET_LIMIT,
    });
    const labels = dashboardQuantReplayLabels(report);

    expect(labels.map((row) => row.label)).toEqual(QUANT_SIGNAL_LABELS);
    expect(labels.every((row) => Number.isFinite(row.count))).toBe(true);
    expect(labels.every((row) => Number.isFinite(row.winRate))).toBe(true);
    expect(labels.every((row) => Number.isFinite(row.averageReturn))).toBe(true);
    expect(labels.every((row) => Number.isFinite(row.falsePositiveRateProxy))).toBe(true);
    expect(labels.every((row) => Number.isFinite(row.liquidityImpactProxy))).toBe(true);
  });

  it("builds dashboard quant family handoff links for signals and replay views", () => {
    expect(dashboardQuantFamilyHref("/quant", "trend_momentum")).toBe("/quant?family=trend_momentum");
    expect(dashboardQuantFamilyHref("/backtest", "volume_expansion")).toBe("/backtest?family=volume_expansion&runType=quant-backtest");
  });

  it("summarizes top quant replay categories for dashboard handoffs", () => {
    const report = runQuantSignalBacktest({
      state: fixtureMarketState,
      top: DASHBOARD_QUANT_BACKTEST_TOP,
      maxWindows: DASHBOARD_QUANT_BACKTEST_MAX_WINDOWS,
      assetLimit: DASHBOARD_QUANT_ASSET_LIMIT,
    });
    const categories = dashboardQuantReplayCategories(report);

    expect(categories.length).toBeLessThanOrEqual(DASHBOARD_QUANT_CATEGORY_TOP);
    expect(categories.length).toBeGreaterThan(0);
    expect(categories.every((row) => row.count > 0)).toBe(true);
    for (let index = 1; index < categories.length; index += 1) {
      expect(categories[index - 1].count).toBeGreaterThanOrEqual(categories[index].count);
    }
    expect(categories.every((row) => Number.isFinite(row.winRate))).toBe(true);
    expect(categories.every((row) => Number.isFinite(row.averageReturn))).toBe(true);
    expect(categories.every((row) => Number.isFinite(row.falsePositiveRateProxy))).toBe(true);
  });

  it("builds dashboard quant category handoff links for signals and replay views", () => {
    expect(dashboardQuantCategoryHref("/quant", "runes")).toBe("/quant?category=runes");
    expect(dashboardQuantCategoryHref("/backtest", "uncut gems")).toBe("/backtest?category=uncut+gems&runType=quant-backtest");
  });

  it("builds dashboard quant label handoff links for signals and replay views", () => {
    expect(dashboardQuantLabelHref("/quant", "Watch")).toBe("/quant?label=watch");
    expect(dashboardQuantLabelHref("/backtest", "Accumulate Candidate")).toBe("/backtest?label=accumulate_candidate&runType=quant-backtest");
  });

  it("builds dashboard quant preset handoff links for signals and replay views", () => {
    const presets = dashboardQuantPresetHandoffs();

    expect(presets.map((preset) => preset.id)).toEqual([
      "cross-source-persistence",
      "volatility-compression",
      "season-demand",
    ]);
    expect(dashboardQuantPresetHref("/quant", "season-demand")).toBe("/quant?preset=season-demand");
    expect(dashboardQuantPresetHref("/backtest", "season-demand")).toBe("/backtest?preset=season-demand&runType=quant-backtest");
  });

  it("ranks avoid leaders by stronger downside pressure before display score", () => {
    const report = testReport([
      testSignal({ id: "accumulate-low", label: "Accumulate Candidate", score: 72 }),
      testSignal({ id: "accumulate-high", label: "Accumulate Candidate", score: 91 }),
      testSignal({ id: "avoid-mild", label: "Avoid / Distribution Risk", score: 42 }),
      testSignal({ id: "avoid-severe", label: "Avoid / Distribution Risk", score: 12 }),
      testSignal({ id: "watch", label: "Watch", score: 68 }),
    ]);
    const leaders = dashboardSignalLeaders(report, ["Accumulate Candidate", "Avoid / Distribution Risk"], 2);

    expect(leaders[0].signals.map((signal) => signal.id)).toEqual(["accumulate-high", "accumulate-low"]);
    expect(leaders[1].signals.map((signal) => signal.id)).toEqual(["avoid-severe", "avoid-mild"]);
    expect(leaders[1].total).toBe(2);
  });

  it("summarizes cloud/local sync state for the first-screen dashboard", () => {
    expect(dashboardSyncStatus(ingestionStatusSlice({ configured: false }))).toBe("not_configured");
    expect(dashboardSyncStatus(ingestionStatusSlice({ configured: true }))).toBe("unknown");
    expect(dashboardSyncStatus(ingestionStatusSlice({ configured: true, syncStatus: "in_sync" }))).toBe("in_sync");
  });

  it("summarizes latest ingestion runs and errors for the first-screen dashboard", () => {
    const ingestion = ingestionRunStatusSlice();
    const latestRuns = dashboardLatestIngestionRuns(ingestion);
    const errorSummary = dashboardIngestionErrorSummary(ingestion);

    expect(latestRuns.map((run) => `${run.target}:${run.status}`)).toEqual(["remote:failed", "local:ok"]);
    expect(errorSummary.failedRunCount).toBe(1);
    expect(errorSummary.errorCount).toBe(1);
    expect(errorSummary.errors).toEqual(["remote: market snapshot upsert failed"]);
  });

  it("detects legacy cached strategies without execution economics", () => {
    const current = runDryRun(fixtureMarketState, { top: 5, minRoi: 0.03, minLiquidity: 10 }).strategies[0];
    const legacy = { ...current } as Partial<Strategy>;
    delete legacy.volumeMinEx;

    expect(strategyHasExecutionEconomics(current)).toBe(true);
    expect(strategyHasExecutionEconomics(legacy as Strategy)).toBe(false);
  });
});
