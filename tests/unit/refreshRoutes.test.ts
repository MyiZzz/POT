import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { refreshMarketCacheMock } = vi.hoisted(() => ({
  refreshMarketCacheMock: vi.fn(),
}));

const successfulRefreshResult = {
  refreshed: true,
  cacheStatus: "refreshed",
  ageMinutes: 0,
  maxAgeMinutes: 60,
  state: {
    refreshedAt: "2026-06-11T20:00:00.000Z",
    snapshots: [{ assetId: "divine" }],
    exchangeEdges: [],
  },
  strategies: [{ id: "strategy" }],
  persistence: {
    postgresEnabled: false,
    postgresPersisted: false,
    postgresRequired: false,
    runId: "refresh-run",
  },
};

const successfulRefreshBody = {
  ok: true,
  refreshed: true,
  cacheStatus: "refreshed",
  ageMinutes: 0,
  maxAgeMinutes: 60,
  refreshedAt: "2026-06-11T20:00:00.000Z",
  snapshotCount: 1,
  strategyCount: 1,
  persistence: successfulRefreshResult.persistence,
  manualOnly: true,
};

vi.mock("@/lib/refresh/marketCache", () => ({
  refreshMarketCache: refreshMarketCacheMock,
}));

import { GET as cronRefresh } from "@/app/api/cron/refresh/route";
import { POST as manualRefresh } from "@/app/api/refresh/route";

describe("refresh API route failures", () => {
  beforeEach(() => {
    refreshMarketCacheMock.mockReset();
  });

  it("rejects cron refreshes without the configured refresh secret", async () => {
    const originalSecret = process.env.CRON_SECRET;
    try {
      process.env.CRON_SECRET = "secret";

      const response = await cronRefresh(new NextRequest("https://pot.test/api/cron/refresh"));
      const body = await response.json();

      expect(response.status).toBe(401);
      expect(body).toEqual({
        ok: false,
        error: "Unauthorized refresh secret.",
      });
      expect(refreshMarketCacheMock).not.toHaveBeenCalled();
    } finally {
      if (originalSecret === undefined) {
        delete process.env.CRON_SECRET;
      } else {
        process.env.CRON_SECRET = originalSecret;
      }
    }
  });

  it("returns structured 503 JSON when required cron persistence has no database URL", async () => {
    const originalSecret = process.env.CRON_SECRET;
    try {
      process.env.CRON_SECRET = "secret";
      refreshMarketCacheMock.mockRejectedValueOnce(new Error("DATABASE_URL is not configured."));

      const response = await cronRefresh(new NextRequest("https://pot.test/api/cron/refresh?persist=%20REQUIRED%20", {
        headers: { authorization: "Bearer secret" },
      }));
      const body = await response.json();

      expect(response.status).toBe(503);
      expect(body).toMatchObject({
        ok: false,
        error: "Postgres persistence is not configured.",
        reason: "DATABASE_URL is not configured.",
        postgresRequired: true,
        manualOnly: true,
      });
      expect(body.actionItems).toContain("Set DATABASE_URL before running a required persistence refresh.");
      expect(JSON.stringify(body)).not.toContain("postgres://");
      expect(JSON.stringify(body)).not.toContain("password");
      expect(refreshMarketCacheMock).toHaveBeenCalledWith(expect.objectContaining({
        postgresPersistence: "required",
        postgresPersistMode: "cron",
      }));
    } finally {
      if (originalSecret === undefined) {
        delete process.env.CRON_SECRET;
      } else {
        process.env.CRON_SECRET = originalSecret;
      }
    }
  });

  it("returns the manual refresh success fields with an edge count", async () => {
    const originalSecret = process.env.CRON_SECRET;
    try {
      process.env.CRON_SECRET = "secret";
      refreshMarketCacheMock.mockResolvedValueOnce(successfulRefreshResult);

      const response = await manualRefresh(new NextRequest("https://pot.test/api/refresh", {
        method: "POST",
        headers: { authorization: "Bearer secret" },
      }));
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(Object.keys(body)).toEqual([
        "ok", "refreshed", "cacheStatus", "ageMinutes", "maxAgeMinutes", "refreshedAt",
        "snapshotCount", "edgeCount", "strategyCount", "persistence", "manualOnly",
      ]);
      expect(body).toEqual({ ...successfulRefreshBody, edgeCount: 0 });
    } finally {
      if (originalSecret === undefined) {
        delete process.env.CRON_SECRET;
      } else {
        process.env.CRON_SECRET = originalSecret;
      }
    }
  });

  it("supports cache-only cron refreshes without requiring Postgres persistence", async () => {
    const originalSecret = process.env.CRON_SECRET;
    try {
      process.env.CRON_SECRET = "secret";
      refreshMarketCacheMock.mockResolvedValueOnce(successfulRefreshResult);

      const response = await cronRefresh(new NextRequest("https://pot.test/api/cron/refresh?force=1&persist=disabled", {
        headers: { authorization: "Bearer secret" },
      }));
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(Object.keys(body)).toEqual([
        "ok", "refreshed", "cacheStatus", "ageMinutes", "maxAgeMinutes", "refreshedAt",
        "snapshotCount", "strategyCount", "persistence", "manualOnly",
      ]);
      expect(body).toEqual(successfulRefreshBody);
      expect(body).not.toHaveProperty("edgeCount");
      expect(refreshMarketCacheMock).toHaveBeenCalledWith(expect.objectContaining({
        force: true,
        postgresPersistence: "disabled",
        postgresPersistMode: "cron",
      }));
    } finally {
      if (originalSecret === undefined) {
        delete process.env.CRON_SECRET;
      } else {
        process.env.CRON_SECRET = originalSecret;
      }
    }
  });

  it("redacts credential-shaped refresh failures", async () => {
    const originalSecret = process.env.CRON_SECRET;
    try {
      process.env.CRON_SECRET = "secret";
      refreshMarketCacheMock.mockRejectedValueOnce(
        new Error("password authentication failed for postgresql://user:secret@db.example.test/pot"),
      );

      const response = await cronRefresh(new NextRequest("https://pot.test/api/cron/refresh", {
        headers: { authorization: "Bearer secret" },
      }));
      const body = await response.json();

      expect(response.status).toBe(502);
      expect(body).toMatchObject({
        ok: false,
        error: "Refresh failed.",
        reason: "Database refresh failed. Check database credentials, connectivity, and permissions.",
        postgresRequired: false,
      });
      expect(JSON.stringify(body)).not.toContain("user:secret");
      expect(JSON.stringify(body)).not.toContain("db.example.test");
    } finally {
      if (originalSecret === undefined) {
        delete process.env.CRON_SECRET;
      } else {
        process.env.CRON_SECRET = originalSecret;
      }
    }
  });
});
