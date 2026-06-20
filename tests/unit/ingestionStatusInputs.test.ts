import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getDatabaseStatusMock,
  loadLatestBacktestMock,
  loadLatestStrategiesMock,
  loadMarketStateMock,
} = vi.hoisted(() => ({
  getDatabaseStatusMock: vi.fn(),
  loadLatestBacktestMock: vi.fn(),
  loadLatestStrategiesMock: vi.fn(),
  loadMarketStateMock: vi.fn(),
}));

vi.mock("@/lib/storage", () => ({
  loadLatestBacktest: loadLatestBacktestMock,
  loadLatestStrategies: loadLatestStrategiesMock,
  loadMarketState: loadMarketStateMock,
}));

vi.mock("@/lib/db/migrations", () => ({
  getDatabaseStatus: getDatabaseStatusMock,
}));

import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { getIngestionStatus } from "@/lib/ingestion/status";

type DatabaseTarget = "remote" | "local";

function databaseStatus(target: DatabaseTarget = "remote") {
  return {
    target,
    envVar: target === "remote" ? "DATABASE_URL" : "POT_LOCAL_DATABASE_URL",
    configured: false,
    maskedUrl: null,
    connected: false,
    migrations: [{ id: "0001", title: "initial schema", applied: false }],
    overview: null,
  };
}

describe("getIngestionStatus inputs", () => {
  beforeEach(() => {
    getDatabaseStatusMock.mockReset();
    loadLatestBacktestMock.mockReset();
    loadLatestStrategiesMock.mockReset();
    loadMarketStateMock.mockReset();
    getDatabaseStatusMock.mockImplementation(async (target: DatabaseTarget = "remote") => databaseStatus(target));
  });

  it("reuses provided cache and summary inputs without loading storage", async () => {
    const status = await getIngestionStatus({
      cacheState: Promise.resolve(fixtureMarketState),
      latestStrategies: Promise.resolve([]),
      latestBacktest: Promise.resolve(null),
      deploymentEnv: {
        VERCEL: "1",
        VERCEL_ENV: "preview",
        VERCEL_URL: "pot-preview.example.test",
        VERCEL_GIT_COMMIT_SHA: "abcdef1234567890abcdef1234567890abcdef12345678",
        VERCEL_GIT_COMMIT_REF: "main",
      },
    });

    expect(loadMarketStateMock).not.toHaveBeenCalled();
    expect(loadLatestStrategiesMock).not.toHaveBeenCalled();
    expect(loadLatestBacktestMock).not.toHaveBeenCalled();
    expect(getDatabaseStatusMock).toHaveBeenCalledWith("remote");
    expect(getDatabaseStatusMock).toHaveBeenCalledWith("local");
    expect(status.cache.available).toBe(true);
    expect(status.cache.audit?.assets).toBeGreaterThan(0);
    expect(status.deployment).toMatchObject({
      provider: "vercel",
      environment: "preview",
      url: "pot-preview.example.test",
      commitSha: "abcdef1234567890abcdef1234567890abcdef12345678",
      commitRef: "main",
    });
    expect(status.strategies.latestCount).toBe(0);
    expect(status.backtest.available).toBe(false);
  });

  it("keeps the default cache-loading fallback when no input is provided", async () => {
    loadMarketStateMock.mockRejectedValueOnce(new Error("missing cache"));
    loadLatestStrategiesMock.mockResolvedValueOnce(null);
    loadLatestBacktestMock.mockResolvedValueOnce(null);

    const status = await getIngestionStatus();

    expect(loadMarketStateMock).toHaveBeenCalledWith(false);
    expect(loadLatestStrategiesMock).toHaveBeenCalledTimes(1);
    expect(loadLatestBacktestMock).toHaveBeenCalledTimes(1);
    expect(status.cache.available).toBe(false);
    expect(status.cache.freshness.status).toBe("missing");
  });
});
