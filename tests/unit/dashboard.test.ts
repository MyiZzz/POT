import { describe, expect, it } from "vitest";
import {
  DASHBOARD_LEADER_LABELS,
  DASHBOARD_SIGNAL_FAMILIES,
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
import type { Strategy } from "@/lib/types";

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
      schedule: "0 0 * * *",
      targetSchedule: "0 * * * *",
      scheduleMatchesTarget: false,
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
          missingTables: [],
          notes: [],
          actionItems: [],
        }
      : null,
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

    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts.every((signal) => DASHBOARD_SIGNAL_FAMILIES.includes(signal.family))).toBe(true);
    for (const family of DASHBOARD_SIGNAL_FAMILIES) {
      expect(alerts.filter((signal) => signal.family === family).length).toBeLessThanOrEqual(3);
    }
  });

  it("groups dashboard quant leaders by actionable labels", () => {
    const report = buildQuantSignalReport(fixtureMarketState, { top: 90 });
    const leaders = dashboardSignalLeaders(report);

    expect(leaders.map((group) => group.label)).toEqual(DASHBOARD_LEADER_LABELS);
    expect(leaders.every((group) => group.signals.every((signal) => signal.label === group.label))).toBe(true);
    expect(leaders.every((group) => group.signals.length <= 3)).toBe(true);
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

  it("detects legacy cached strategies without execution economics", () => {
    const current = runDryRun(fixtureMarketState, { top: 5, minRoi: 0.03, minLiquidity: 10 }).strategies[0];
    const legacy = { ...current } as Partial<Strategy>;
    delete legacy.volumeMinEx;

    expect(strategyHasExecutionEconomics(current)).toBe(true);
    expect(strategyHasExecutionEconomics(legacy as Strategy)).toBe(false);
  });
});
