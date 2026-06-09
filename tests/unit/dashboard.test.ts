import { describe, expect, it } from "vitest";
import {
  DASHBOARD_SIGNAL_FAMILIES,
  dashboardSignalAlerts,
  dashboardSyncStatus,
  strategyHasExecutionEconomics,
} from "@/lib/dashboard";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { buildQuantSignalReport } from "@/lib/quant/signals";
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
        persistRequired: true,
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
          rowDeltas: { marketSnapshots: null, exchangePairs: null, itemHistory: null, dailyMarketStats: null, rawSamples: null },
          missingTables: [],
          notes: [],
          actionItems: [],
        }
      : null,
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
