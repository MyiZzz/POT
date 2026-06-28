import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { POST as postRefresh } from "@/app/api/refresh/route";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { buildIngestionDryRunSummary } from "@/lib/ingestion/dryRun";
import { configuredRefreshSecret, validateRefreshSecret } from "@/lib/refresh/auth";
import {
  isMarketStateFresh,
  marketStateAgeMinutes,
  refreshMarketCache,
  shouldPersistMarketStateToPostgres,
} from "@/lib/refresh/marketCache";
import { shouldUseBlobStorage } from "@/lib/storage/fileStore";

function stateAt(refreshedAt: string) {
  return { ...fixtureMarketState, refreshedAt };
}

describe("market refresh cache", () => {
  it("treats market state inside the cooldown window as fresh", () => {
    const state = stateAt("2026-06-09T00:30:00.000Z");
    const now = new Date("2026-06-09T01:00:00.000Z");

    expect(marketStateAgeMinutes(state, now)).toBe(30);
    expect(isMarketStateFresh(state, 60, now)).toBe(true);
  });

  it("treats market state at the cooldown boundary as stale", () => {
    const state = stateAt("2026-06-09T00:00:00.000Z");
    const now = new Date("2026-06-09T01:00:00.000Z");

    expect(marketStateAgeMinutes(state, now)).toBe(60);
    expect(isMarketStateFresh(state, 60, now)).toBe(false);
  });

  it("treats invalid refresh timestamps as stale", () => {
    expect(isMarketStateFresh(stateAt("not-a-date"), 60, new Date("2026-06-09T01:00:00.000Z"))).toBe(false);
  });

  it("only auto-persists to Postgres when a database is configured", () => {
    expect(shouldPersistMarketStateToPostgres("auto", false)).toBe(false);
    expect(shouldPersistMarketStateToPostgres("auto", true)).toBe(true);
    expect(shouldPersistMarketStateToPostgres("disabled", true)).toBe(false);
    expect(shouldPersistMarketStateToPostgres("required", false)).toBe(true);
  });

  it("lets explicit file storage override blob credentials", () => {
    const originalStorage = process.env.POE2ARB_STORAGE;
    const originalBlobToken = process.env.BLOB_READ_WRITE_TOKEN;
    const originalBlobStore = process.env.BLOB_STORE_ID;
    const originalVercel = process.env.VERCEL;

    try {
      process.env.POE2ARB_STORAGE = "file";
      process.env.BLOB_READ_WRITE_TOKEN = "configured";
      process.env.BLOB_STORE_ID = "configured";
      process.env.VERCEL = "1";
      expect(shouldUseBlobStorage()).toBe(false);

      process.env.POE2ARB_STORAGE = "blob";
      expect(shouldUseBlobStorage()).toBe(true);

      delete process.env.POE2ARB_STORAGE;
      delete process.env.VERCEL;
      expect(shouldUseBlobStorage()).toBe(false);

      process.env.VERCEL = "1";
      expect(shouldUseBlobStorage()).toBe(true);
    } finally {
      if (originalStorage === undefined) {
        delete process.env.POE2ARB_STORAGE;
      } else {
        process.env.POE2ARB_STORAGE = originalStorage;
      }
      if (originalBlobToken === undefined) {
        delete process.env.BLOB_READ_WRITE_TOKEN;
      } else {
        process.env.BLOB_READ_WRITE_TOKEN = originalBlobToken;
      }
      if (originalBlobStore === undefined) {
        delete process.env.BLOB_STORE_ID;
      } else {
        process.env.BLOB_STORE_ID = originalBlobStore;
      }
      if (originalVercel === undefined) {
        delete process.env.VERCEL;
      } else {
        process.env.VERCEL = originalVercel;
      }
    }
  });

  it("summarizes ingestion dry runs without enabling writes", () => {
    const summary = buildIngestionDryRunSummary(fixtureMarketState);

    expect(summary).toMatchObject({
      dryRun: true,
      localCacheWritten: false,
      postgresWritten: false,
      refreshedAt: fixtureMarketState.refreshedAt,
      league: fixtureMarketState.league,
      realm: fixtureMarketState.realm,
    });
    expect(summary.audit.marketSnapshots).toBe(fixtureMarketState.snapshots.length);
    expect(summary.audit.exchangePairs).toBe(fixtureMarketState.exchangeEdges.length);
    expect(summary.audit.rawSamples).toBe(fixtureMarketState.rawSamples.length);
    expect(summary.audit.sourceStatuses.poe2scout).toBe("ok");
  });

  it("keeps manual production cache refreshes independent from Postgres readiness without forced rereads", () => {
    const workflow = readFileSync(join(process.cwd(), ".github", "workflows", "refresh-market-cache.yml"), "utf8");

    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).not.toContain("schedule:");
    expect(workflow).not.toContain("force=1");
    expect(workflow).toContain("--header \"Authorization: Bearer ${CRON_SECRET}\"");
    expect(workflow).toContain("/api/cron/refresh?persist=disabled");
    expect(workflow).toContain("/api/cron/refresh?persist=required");
    expect(workflow).toContain('cat "$response_file"');
    expect(workflow).toContain("Cache refresh failed with HTTP ${http_status}");
    expect(workflow).toContain("REQUIRE_POSTGRES_REFRESH");
    expect(workflow).toContain("Postgres refresh is not yet required; continuing after HTTP ${http_status}.");
  });

  it("does not skip required Postgres persistence when the cache is already fresh", async () => {
    const originalRemote = process.env.DATABASE_URL;
    const originalStorage = process.env.POE2ARB_STORAGE;
    const originalBlobToken = process.env.BLOB_READ_WRITE_TOKEN;
    const originalBlobStore = process.env.BLOB_STORE_ID;

    try {
      delete process.env.DATABASE_URL;
      process.env.POE2ARB_STORAGE = "file";
      delete process.env.BLOB_READ_WRITE_TOKEN;
      delete process.env.BLOB_STORE_ID;

      await expect(refreshMarketCache({
        maxAgeMinutes: 10_000_000,
        postgresPersistence: "required",
        postgresPersistMode: "cron",
      })).rejects.toThrow("DATABASE_URL is not configured.");
    } finally {
      if (originalRemote === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = originalRemote;
      }
      if (originalStorage === undefined) {
        delete process.env.POE2ARB_STORAGE;
      } else {
        process.env.POE2ARB_STORAGE = originalStorage;
      }
      if (originalBlobToken === undefined) {
        delete process.env.BLOB_READ_WRITE_TOKEN;
      } else {
        process.env.BLOB_READ_WRITE_TOKEN = originalBlobToken;
      }
      if (originalBlobStore === undefined) {
        delete process.env.BLOB_STORE_ID;
      } else {
        process.env.BLOB_STORE_ID = originalBlobStore;
      }
    }
  });

  it("requires the configured refresh secret for refresh endpoints", () => {
    expect(validateRefreshSecret({ configuredSecret: "secret", authorization: null })).toMatchObject({
      ok: false,
      status: 401,
    });
    expect(validateRefreshSecret({ configuredSecret: "secret", authorization: "Bearer secret" })).toEqual({ ok: true });
    expect(validateRefreshSecret({ configuredSecret: "secret", authorization: "bearer secret" })).toEqual({ ok: true });
    expect(validateRefreshSecret({ configuredSecret: "secret", headerSecret: "secret" })).toEqual({ ok: true });
    expect(validateRefreshSecret({ configuredSecret: "secret", querySecret: "secret" })).toEqual({ ok: true });
  });

  it("uses the fallback refresh secret when CRON_SECRET is blank", () => {
    expect(configuredRefreshSecret({
      CRON_SECRET: " ",
      POE2ARB_REFRESH_SECRET: " fallback-secret ",
    })).toBe("fallback-secret");
  });

  it("blocks production refreshes when no refresh secret is configured", () => {
    expect(validateRefreshSecret({ vercelEnv: "production" })).toMatchObject({
      ok: false,
      status: 503,
    });
    expect(validateRefreshSecret({ vercelEnv: "development" })).toEqual({ ok: true });
  });

  it("blocks the manual refresh route when a configured secret is missing", async () => {
    const originalSecret = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "secret";

    try {
      const response = await postRefresh(new NextRequest("https://pot.test/api/refresh", { method: "POST" }));

      expect(response.status).toBe(401);
      await expect(response.json()).resolves.toMatchObject({
        ok: false,
        error: "Unauthorized refresh secret.",
      });
    } finally {
      if (originalSecret === undefined) {
        delete process.env.CRON_SECRET;
      } else {
        process.env.CRON_SECRET = originalSecret;
      }
    }
  });
});
