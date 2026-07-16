import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IngestionStatus } from "@/lib/ingestion/status";

const { getIngestionStatusMock, loadMarketStateMock } = vi.hoisted(() => ({
  getIngestionStatusMock: vi.fn(),
  loadMarketStateMock: vi.fn(),
}));

vi.mock("@/lib/ingestion/status", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ingestion/status")>();
  return {
    ...actual,
    getIngestionStatus: getIngestionStatusMock,
  };
});

vi.mock("@/lib/storage", () => ({
  loadMarketState: loadMarketStateMock,
}));

import SourcesPage from "@/app/sources/page";
import { auditLocalMarketState } from "@/lib/db/audit";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";

function statusFixture(): IngestionStatus {
  const database = {
    configured: false,
    connected: false,
    migrationsApplied: 0,
    migrationsPending: 2,
    overview: null,
  };
  return {
    ok: true,
    deployment: {
      provider: "local",
      environment: null,
      url: null,
      commitSha: null,
      commitRef: null,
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
      audit: auditLocalMarketState(fixtureMarketState),
    },
    strategies: { latestCount: 3 },
    backtest: { available: true, tradeCount: 2 },
    database,
    databaseTargets: {
      remote: database,
      local: database,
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
      secretConfigured: false,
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
    commands: [],
    manualOnly: true,
  };
}

describe("sources page", () => {
  beforeEach(() => {
    getIngestionStatusMock.mockReset();
    loadMarketStateMock.mockReset();
    loadMarketStateMock.mockResolvedValue(fixtureMarketState);
    getIngestionStatusMock.mockResolvedValue(statusFixture());
  });

  it("exposes cached source and ingestion report exports", async () => {
    const element = await SourcesPage({ searchParams: Promise.resolve({}) });
    const html = renderToStaticMarkup(element);

    expect(loadMarketStateMock).toHaveBeenCalledWith(true);
    expect(html).toContain("Sources and ingestion");
    expect(html).toContain("href=\"/api/sources?format=csv\"");
    expect(html).toContain("href=\"/api/sources?format=markdown\"");
    expect(html).toContain("href=\"/api/ingestion?format=csv\"");
    expect(html).toContain("href=\"/api/ingestion?format=markdown\"");
  });

  it("preserves the selected locale on report export links", async () => {
    const element = await SourcesPage({ searchParams: Promise.resolve({ lang: "zh-Hant" }) });
    const html = renderToStaticMarkup(element);

    expect(html).toContain("href=\"/api/sources?format=csv&amp;lang=zh-Hant\"");
    expect(html).toContain("href=\"/api/ingestion?format=markdown&amp;lang=zh-Hant\"");
  });

  it("renders remote and local warehouse metrics in their established order", async () => {
    const status = statusFixture();
    const baseSync: NonNullable<IngestionStatus["sync"]> = {
      status: "unknown",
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
      rowDeltaDirections: {
        marketSnapshots: "unknown",
        exchangePairs: "unknown",
        itemHistory: "unknown",
        dailyMarketStats: "unknown",
        rawSamples: "unknown",
        sourceHealth: "unknown",
      },
      missingTables: [],
      notes: [],
      actionItems: [],
    };
    status.databaseTargets = {
      remote: { ...status.database, migrationsApplied: 11, migrationsPending: 12 },
      local: { ...status.database, migrationsApplied: 21, migrationsPending: 22 },
    };
    status.syncTargets = {
      remote: { ...baseSync, status: "in_sync", remoteLatestSnapshotHour: "remote-hour", actionItems: ["remote", "repair"] },
      local: { ...baseSync, status: "behind_local", remoteLatestSnapshotHour: "local-hour", actionItems: ["local", "repair"] },
    };
    getIngestionStatusMock.mockResolvedValue(status);

    const element = await SourcesPage({ searchParams: Promise.resolve({}) });
    const html = renderToStaticMarkup(element);
    const rows = [...html.matchAll(/<tr><td>([^<]+)<\/td><td>([^<]*)<\/td><\/tr>/g)]
      .map((match) => [match[1], match[2]]);
    const databaseMetrics = [
      "migrations applied", "migrations pending", "public tables", "missing POT tables", "market rows",
      "item history rows", "daily market stats", "raw samples", "source health rows", "latest snapshot hour",
      "latest ingestion run", "latest ingestion status", "latest ingestion errors",
    ];
    const syncMetrics = [
      "sync status", "sync action items", "warehouse latest hour", "market row delta", "exchange row delta",
      "history row delta", "daily stats delta", "raw sample delta", "source health delta",
    ];
    const databaseStart = rows.findIndex(([metric]) => metric === "remote migrations applied");
    const cronStart = rows.findIndex(([metric]) => metric === "cron route");
    const syncStart = rows.findIndex(([metric]) => metric === "remote sync status");

    expect(rows.slice(databaseStart, cronStart)).toEqual([
      ...databaseMetrics.map((metric, index) => [`remote ${metric}`, index === 0 ? "11" : index === 1 ? "12" : "n/a"]),
      ...databaseMetrics.map((metric, index) => [`local ${metric}`, index === 0 ? "21" : index === 1 ? "22" : "n/a"]),
    ]);
    expect(cronStart).toBeGreaterThan(databaseStart);
    expect(syncStart).toBeGreaterThan(cronStart);
    expect(rows.slice(syncStart)).toEqual(([
      ["remote", ["in_sync", "remote repair", "remote-hour"]],
      ["local", ["behind_local", "local repair", "local-hour"]],
    ] as const).flatMap(([target, values]) => syncMetrics.map((metric, index) => [
      `${target} ${metric}`,
      index < 3 ? values[index] : "n/a (unknown)",
    ])));
  });
});
