import { describe, expect, it } from "vitest";
import { buildCacheFreshness, buildDeploymentStatus, type IngestionStatus } from "@/lib/ingestion/status";
import { ingestionStatusCsv } from "@/lib/reports/csv";
import { ingestionStatusMarkdown } from "@/lib/reports/markdown";

const unknownRowDeltaDirections: NonNullable<IngestionStatus["sync"]>["rowDeltaDirections"] = {
  marketSnapshots: "unknown",
  exchangePairs: "unknown",
  itemHistory: "unknown",
  dailyMarketStats: "unknown",
  rawSamples: "unknown",
  sourceHealth: "unknown",
};

function sampleIngestionStatus(): IngestionStatus {
  return {
    ok: true,
    deployment: {
      provider: "vercel",
      environment: "production",
      url: "pot.example.test",
      commitSha: "1234567890abcdef1234567890abcdef12345678",
      commitRef: "main",
    },
    cache: {
      available: true,
      ageMinutes: 195,
      freshness: buildCacheFreshness(true, 195, 60),
      audit: {
        refreshedAt: "2026-06-11T15:00:00.000Z",
        league: "Runes of Aldur",
        realm: "poe2",
        assets: 1129,
        marketSnapshots: 1129,
        exchangePairs: 3274,
        itemHistory: 7545,
        dailyMarketStats: 7545,
        rawSamples: 29,
        sourceHealth: 3,
        snapshotHours: ["2026-06-11T15:00:00.000Z"],
        latestSnapshotHash: "hash",
        sourceStatuses: {
          poe2scout: "degraded",
          poe_ninja: "ok",
        },
        sourceHealthDetails: [
          {
            sourceId: "poe2scout",
            status: "degraded",
            endpoint: "fixture:poe2scout",
            errorMessage: "fixture source degraded",
            sampleItemCount: 28,
          },
          {
            sourceId: "poe_ninja",
            status: "ok",
            endpoint: "fixture:poe_ninja",
            sampleItemCount: 1,
          },
        ],
        rawSampleSourceCounts: {
          poe2scout: 28,
          poe_ninja: 1,
        },
      },
    },
    strategies: {
      latestCount: 50,
    },
    backtest: {
      available: true,
      tradeCount: 24,
    },
    database: {
      configured: false,
      connected: false,
      migrationsApplied: 0,
      migrationsPending: 2,
      overview: null,
    },
    databaseTargets: {
      remote: {
        configured: false,
        connected: false,
        migrationsApplied: 0,
        migrationsPending: 2,
        overview: null,
      },
      local: {
        configured: false,
        connected: false,
        migrationsApplied: 0,
        migrationsPending: 2,
        overview: null,
        errorMessage: "Database status unavailable.",
      },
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
        notes: ["fallback requires a configured warehouse"],
      },
      protected: true,
      secretConfigured: true,
      secretEnvVars: ["CRON_SECRET", "POE2ARB_REFRESH_SECRET"],
      databaseEnvVar: "DATABASE_URL",
      databaseConfigured: false,
      databaseConnected: false,
      migrationsPending: 2,
      productionReady: false,
      missingRequirements: ["DATABASE_URL"],
      actionItems: [
        "Set DATABASE_URL in the Vercel production environment.",
      ],
      notes: ["cron is protected"],
    },
    sync: {
      status: "not_configured",
      localLatestSnapshotHour: "2026-06-11T15:00:00.000Z",
      remoteLatestSnapshotHour: null,
      latestSnapshotDeltaMinutes: null,
      localLatestSnapshotHash: "hash",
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
      notes: ["DATABASE_URL is not configured, so remote warehouse audit cannot run."],
      actionItems: [
        "Set DATABASE_URL for the remote warehouse.",
        "Run npm run cli -- db status after configuring the database URL.",
      ],
    },
    syncTargets: {
      remote: {
        status: "not_configured",
        localLatestSnapshotHour: "2026-06-11T15:00:00.000Z",
        remoteLatestSnapshotHour: null,
        latestSnapshotDeltaMinutes: null,
        localLatestSnapshotHash: "hash",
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
        notes: ["DATABASE_URL is not configured, so remote warehouse audit cannot run."],
        actionItems: [
          "Set DATABASE_URL for the remote warehouse.",
          "Run npm run cli -- db status after configuring the database URL.",
        ],
      },
      local: {
        status: "not_configured",
        localLatestSnapshotHour: "2026-06-11T15:00:00.000Z",
        remoteLatestSnapshotHour: null,
        latestSnapshotDeltaMinutes: null,
        localLatestSnapshotHash: "hash",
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
        notes: ["POT_LOCAL_DATABASE_URL is not configured, so local warehouse audit cannot run."],
        actionItems: [
          "Set POT_LOCAL_DATABASE_URL for the local warehouse.",
          "Run npm run cli -- db status --local after configuring the database URL.",
        ],
      },
    },
    commands: [
      "npm run cli -- ingestion status --format markdown",
      "npm run cli -- sources validate --format markdown",
      "npm run cli -- data refresh --dry-run --format markdown",
      "npm run cli -- db preflight",
      "npm run cli -- db migrate --dry-run",
      "npm run cli -- data audit --remote --format markdown",
      "npm run cli -- db preflight --local",
      "npm run cli -- db migrate --dry-run --local",
      "npm run cli -- data audit --local --format markdown",
    ],
    manualOnly: true,
  };
}

describe("ingestion status cache freshness", () => {
  it("builds deployment metadata from safe Vercel environment variables", () => {
    expect(buildDeploymentStatus({
      VERCEL: "1",
      VERCEL_ENV: "production",
      VERCEL_URL: "pot.example.test",
      VERCEL_GIT_COMMIT_SHA: "abcdef1234567890",
      VERCEL_GIT_COMMIT_REF: "main",
    })).toEqual({
      provider: "vercel",
      environment: "production",
      url: "pot.example.test",
      commitSha: "abcdef1234567890",
      commitRef: "main",
    });
  });

  it("marks available cache fresh while it is inside the near-hourly target", () => {
    expect(buildCacheFreshness(true, 12, 60)).toMatchObject({
      status: "fresh",
      targetMaxAgeMinutes: 60,
      ageMinutes: 12,
      staleByMinutes: null,
      actionItems: [],
    });
  });

  it("marks available cache stale when it exceeds the near-hourly target", () => {
    const freshness = buildCacheFreshness(true, 195, 60);

    expect(freshness).toMatchObject({
      status: "stale",
      targetMaxAgeMinutes: 60,
      ageMinutes: 195,
      staleByMinutes: 135,
    });
    expect(freshness.actionItems.join(" ")).toContain("cron");
    expect(freshness.actionItems.join(" ")).toContain("phase verify --refresh-cache");
    expect(freshness.actionItems.join(" ")).toContain("workflow_dispatch");
    expect(freshness.actionItems.join(" ")).toContain("deploy smoke --refresh-cache");
  });

  it("separates missing cache from stale cache", () => {
    const freshness = buildCacheFreshness(false, null, 60);

    expect(freshness).toMatchObject({
      status: "missing",
      ageMinutes: null,
      staleByMinutes: null,
    });
    expect(freshness.actionItems.join(" ")).toContain("phase verify --refresh-cache");
    expect(freshness.actionItems.join(" ")).toContain("workflow_dispatch");
  });

  it("marks invalid cache timestamps as unknown freshness", () => {
    expect(buildCacheFreshness(true, null, 60)).toMatchObject({
      status: "unknown",
      ageMinutes: null,
      staleByMinutes: null,
    });
  });

  it("renders an ops-safe Markdown status report", () => {
    const status = sampleIngestionStatus();
    status.databaseTargets.remote.overview = {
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
      latestSnapshotHour: "2026-06-11T15:00:00.000Z",
      latestSnapshotHash: "hash",
      latestIngestionRun: {
        runId: "manual:poe2scout:Runes of Aldur:poe2:2026-06-11T15:00:00.000Z",
        mode: "manual",
        sourceId: "poe2scout",
        startedAt: "2026-06-11T15:00:00.000Z",
        finishedAt: "2026-06-11T15:01:00.000Z",
        status: "failed",
        rowsInserted: 0,
        rowsUpdated: 0,
        errorMessages: ["market snapshot upsert failed"],
        notes: null,
      },
    };
    const markdown = ingestionStatusMarkdown(status);

    expect(markdown).toContain("# Ingestion Status");
    expect(markdown).toContain("## Deployment");
    expect(markdown).toContain("- provider: vercel");
    expect(markdown).toContain("- git ref: main");
    expect(markdown).toContain("- git commit sha: 1234567890abcdef1234567890abcdef12345678");
    expect(markdown).toContain("- cache freshness: stale");
    expect(markdown).toContain("## Cron Readiness");
    expect(markdown).toContain("- missing requirements: DATABASE_URL");
    expect(markdown).toContain("## Remote Warehouse");
    expect(markdown).toContain("- strategy runs: 2");
    expect(markdown).toContain("- quant signals: 36");
    expect(markdown).toContain("- backtest runs: 4");
    expect(markdown).toContain("- backtest trades: 48");
    expect(markdown).toContain("- latest ingestion status: failed");
    expect(markdown).toContain("- latest ingestion errors: market snapshot upsert failed");
    expect(markdown).toContain("## Local Sync");
    expect(markdown).toContain("| poe2scout | degraded |");
    expect(markdown).toContain("Set DATABASE_URL for the remote warehouse.");
    expect(markdown).toContain("Set POT_LOCAL_DATABASE_URL for the local warehouse.");
    expect(markdown).toContain("## Next Commands");
    expect(markdown).toContain("npm run cli -- ingestion status --format markdown");
    expect(markdown).toContain("npm run cli -- data audit --local --format markdown");
    expect(markdown).not.toContain("postgres://");
    expect(markdown).not.toContain("password");
  });

  it("renders an ops-safe CSV status report with latest ingestion run evidence", () => {
    const status = sampleIngestionStatus();
    status.databaseTargets.remote.overview = {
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
      latestSnapshotHour: "2026-06-11T15:00:00.000Z",
      latestSnapshotHash: "hash",
      latestIngestionRun: {
        runId: "manual:poe2scout:Runes of Aldur:poe2:2026-06-11T15:00:00.000Z",
        mode: "manual",
        sourceId: "poe2scout",
        startedAt: "2026-06-11T15:00:00.000Z",
        finishedAt: "2026-06-11T15:01:00.000Z",
        status: "failed",
        rowsInserted: 0,
        rowsUpdated: 0,
        errorMessages: [
          "market snapshot upsert failed",
          "postgres://user:pass@example.test/db password=plain-text",
        ],
        notes: null,
      },
    };
    const csv = ingestionStatusCsv(status);

    expect(csv.split("\n")[0]).toContain("remote_latest_ingestion_status");
    expect(csv.split("\n")[0]).toContain("deployment_git_commit_sha");
    expect(csv.split("\n")[0]).toContain("commands");
    expect(csv).toContain("1234567890abcdef1234567890abcdef12345678");
    expect(csv).toContain("failed");
    expect(csv).toContain("market snapshot upsert failed");
    expect(csv).toContain("npm run cli -- data audit --local --format markdown");
    expect(csv).toContain("[redacted database url]");
    expect(csv).toContain("password=[redacted]");
    expect(csv).not.toContain("postgres://");
    expect(csv).not.toContain("plain-text");
  });
});
