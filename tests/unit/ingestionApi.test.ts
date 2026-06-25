import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IngestionStatus } from "@/lib/ingestion/status";

const { getIngestionStatusMock } = vi.hoisted(() => ({
  getIngestionStatusMock: vi.fn(),
}));

vi.mock("@/lib/ingestion/status", () => ({
  getIngestionStatus: getIngestionStatusMock,
}));

import { GET } from "@/app/api/ingestion/route";

function statusFixture(): IngestionStatus {
  return {
    ok: true,
    deployment: {
      provider: "vercel",
      environment: "production",
      url: "pot.example.test",
      commitSha: "abcdef1234567890abcdef1234567890abcdef12345678",
      commitRef: "main",
    },
    cache: {
      available: true,
      ageMinutes: 12,
      freshness: {
        status: "fresh",
        targetMaxAgeMinutes: 60,
        ageMinutes: 12,
        staleByMinutes: null,
        summary: "Market cache is within the near-hourly freshness target.",
        actionItems: [],
      },
      audit: {
        refreshedAt: "2026-06-11T15:00:00.000Z",
        league: "Runes of Aldur",
        realm: "poe2",
        assets: 2,
        marketSnapshots: 2,
        exchangePairs: 1,
        itemHistory: 2,
        dailyMarketStats: 2,
        rawSamples: 1,
        sourceHealth: 1,
        snapshotHours: ["2026-06-11T15:00:00.000Z"],
        latestSnapshotHash: "hash",
        sourceStatuses: { poe2scout: "ok" },
        sourceHealthDetails: [{
          sourceId: "poe2scout",
          status: "ok",
          endpoint: "fixture:poe2scout",
          sampleItemCount: 1,
        }],
        rawSampleSourceCounts: { poe2scout: 1 },
      },
    },
    strategies: { latestCount: 3 },
    backtest: { available: true, tradeCount: 2 },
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
        notes: [],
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
      actionItems: ["Set DATABASE_URL in the Vercel production environment."],
      notes: [],
    },
    sync: null,
    syncTargets: {
      remote: null,
      local: null,
    },
    commands: [
      "npm run cli -- ingestion status --format markdown",
      "npm run cli -- sources validate --format markdown",
      "npm run cli -- data refresh --dry-run --format markdown",
    ],
    manualOnly: true,
  };
}

describe("ingestion API route", () => {
  beforeEach(() => {
    getIngestionStatusMock.mockReset();
  });

  it("returns JSON by default", async () => {
    getIngestionStatusMock.mockResolvedValueOnce(statusFixture());

    const response = await GET(new NextRequest("https://pot.test/api/ingestion"));
    const body = await response.json();

    expect(response.headers.get("content-type")).toContain("application/json");
    expect(body.deployment.commitSha).toBe("abcdef1234567890abcdef1234567890abcdef12345678");
    expect(body.cache.freshness.status).toBe("fresh");
    expect(body.cron.missingRequirements).toContain("DATABASE_URL");
    expect(body.commands).toContain("npm run cli -- ingestion status --format markdown");
  });

  it("rejects unknown ingestion report formats before loading status", async () => {
    const response = await GET(new NextRequest("https://pot.test/api/ingestion?format=yaml"));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toMatchObject({
      ok: false,
      error: "unknown_format",
      format: "yaml",
      supportedFormats: ["json", "markdown", "md", "csv"],
    });
    expect(getIngestionStatusMock).not.toHaveBeenCalled();
  });

  it("returns an ops-safe Markdown attachment when requested", async () => {
    getIngestionStatusMock.mockResolvedValueOnce(statusFixture());

    const response = await GET(new NextRequest("https://pot.test/api/ingestion?format=%20MD%20"));
    const body = await response.text();

    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("content-disposition")).toBe("attachment; filename=\"ingestion-status.md\"");
    expect(body).toContain("# Ingestion Status");
    expect(body).toContain("## Cron Readiness");
    expect(body).toContain("## Next Commands");
    expect(body).toContain("Set DATABASE_URL in the Vercel production environment.");
    expect(body).not.toContain("postgres://");
    expect(body).not.toContain("password");
  });

  it("returns an ops-safe CSV attachment when requested", async () => {
    const status = statusFixture();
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
    getIngestionStatusMock.mockResolvedValueOnce(status);

    const response = await GET(new NextRequest("https://pot.test/api/ingestion?format=csv"));
    const body = await response.text();

    expect(response.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("content-disposition")).toBe("attachment; filename=\"ingestion-status.csv\"");
    expect(body.split("\n")[0]).toContain("cache_freshness");
    expect(body).toContain("remote_latest_ingestion_status");
    expect(body).toContain("failed");
    expect(body).toContain("market snapshot upsert failed");
    expect(body).not.toContain("postgres://");
    expect(body).not.toContain("password");
  });
});
