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
      protected: true,
      secretConfigured: true,
      secretEnvVars: ["CRON_SECRET", "POE2ARB_REFRESH_SECRET"],
      databaseEnvVar: "DATABASE_URL",
      databaseConfigured: false,
      databaseConnected: false,
      migrationsPending: 2,
      productionReady: false,
      missingRequirements: ["DATABASE_URL", "Vercel Pro plan for hourly cron"],
      actionItems: ["Set DATABASE_URL in the Vercel production environment."],
      notes: [],
    },
    sync: null,
    syncTargets: {
      remote: null,
      local: null,
    },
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
    expect(body.cache.freshness.status).toBe("fresh");
    expect(body.cron.missingRequirements).toContain("DATABASE_URL");
  });

  it("returns an ops-safe Markdown attachment when requested", async () => {
    getIngestionStatusMock.mockResolvedValueOnce(statusFixture());

    const response = await GET(new NextRequest("https://pot.test/api/ingestion?format=markdown"));
    const body = await response.text();

    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("content-disposition")).toBe("attachment; filename=\"ingestion-status.md\"");
    expect(body).toContain("# Ingestion Status");
    expect(body).toContain("## Cron Readiness");
    expect(body).toContain("Set DATABASE_URL in the Vercel production environment.");
    expect(body).not.toContain("postgres://");
    expect(body).not.toContain("password");
  });
});
