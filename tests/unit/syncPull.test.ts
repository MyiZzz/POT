import { describe, expect, it } from "vitest";
import { auditLocalMarketState } from "@/lib/db/audit";
import type { PullMarketStateOptions } from "@/lib/db/postgresPull";
import { compareSyncPullAudits, runSyncPull, syncPullErrorMessage } from "@/lib/db/syncPull";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { syncPullCsv } from "@/lib/reports/csv";
import { syncPullMarkdown } from "@/lib/reports/markdown";
import type { MarketState, RawSample, SourceHealth } from "@/lib/types";

function cloneFixture(): MarketState {
  return JSON.parse(JSON.stringify(fixtureMarketState)) as MarketState;
}

function stateAt(capturedAt: string): MarketState {
  const state = cloneFixture();
  return {
    ...state,
    refreshedAt: capturedAt,
    sourceHealth: state.sourceHealth.map((health) => ({
      ...health,
      lastCheckedAt: capturedAt,
      lastSuccessAt: health.lastSuccessAt ? capturedAt : undefined,
    })),
    snapshots: state.snapshots.map((snapshot) => ({ ...snapshot, capturedAt })),
    exchangeEdges: state.exchangeEdges.map((edge) => ({ ...edge, capturedAt })),
    rawSamples: state.rawSamples.map((sample) => ({ ...sample, capturedAt })),
  };
}

function extraRawSample(capturedAt: string): RawSample {
  return {
    sourceId: "sync-test",
    capturedAt,
    endpoint: "fixture:sync-test",
    statusCode: 200,
    excerpt: "Extra sync pull audit sample.",
  };
}

function extraSourceHealth(capturedAt: string): SourceHealth {
  return {
    sourceId: "sync-test",
    status: "ok",
    lastCheckedAt: capturedAt,
    lastSuccessAt: capturedAt,
    freshnessMinutes: 0,
    rateLimitPolicy: "fixture",
    sampleItemCount: 1,
    endpoint: "fixture:sync-test",
  };
}

describe("sync pull audit comparison", () => {
  it("recommends merge when the pulled warehouse is newer than the local cache", () => {
    const local = auditLocalMarketState(stateAt("2026-06-10T10:15:00.000Z"));
    const pulled = auditLocalMarketState(stateAt("2026-06-10T11:15:00.000Z"));

    const comparison = compareSyncPullAudits(local, pulled);

    expect(comparison).toMatchObject({
      status: "pulled_ahead",
      recommendedAction: "merge",
      recommendedWriteMode: "merge",
      latestSnapshotDeltaMinutes: 60,
    });
    expect(comparison.notes).toContain("Pulled warehouse latest snapshot hour is newer than the local cache.");
  });

  it("recommends skipping writes when the local cache is newer than the pulled warehouse", () => {
    const local = auditLocalMarketState(stateAt("2026-06-10T11:15:00.000Z"));
    const pulled = auditLocalMarketState(stateAt("2026-06-10T10:15:00.000Z"));

    const comparison = compareSyncPullAudits(local, pulled);

    expect(comparison).toMatchObject({
      status: "local_ahead",
      recommendedAction: "skip",
      recommendedWriteMode: null,
      latestSnapshotDeltaMinutes: -60,
    });
  });

  it("detects row count deltas before same-hour snapshot hash mismatches", () => {
    const localState = stateAt("2026-06-10T11:15:00.000Z");
    const pulledState = {
      ...stateAt("2026-06-10T11:15:00.000Z"),
      rawSamples: [...localState.rawSamples, extraRawSample("2026-06-10T11:20:00.000Z")],
    };

    const comparison = compareSyncPullAudits(auditLocalMarketState(localState), auditLocalMarketState(pulledState));

    expect(comparison).toMatchObject({
      status: "row_count_delta",
      recommendedAction: "merge",
      recommendedWriteMode: "merge",
    });
    expect(comparison.rowDeltas.rawSamples).toBe(1);
  });

  it("detects source health row deltas before treating a same-hour pull as in sync", () => {
    const localState = stateAt("2026-06-10T11:15:00.000Z");
    const pulledState = {
      ...stateAt("2026-06-10T11:15:00.000Z"),
      sourceHealth: [...localState.sourceHealth, extraSourceHealth("2026-06-10T11:20:00.000Z")],
    };

    const comparison = compareSyncPullAudits(auditLocalMarketState(localState), auditLocalMarketState(pulledState));

    expect(comparison).toMatchObject({
      status: "row_count_delta",
      recommendedAction: "merge",
      recommendedWriteMode: "merge",
    });
    expect(comparison.rowDeltas.sourceHealth).toBe(1);
  });

  it("labels pulled and local row count advantages for operator review", () => {
    const localBase = stateAt("2026-06-10T11:15:00.000Z");
    const pulledBase = stateAt("2026-06-10T11:15:00.000Z");
    const localState = {
      ...localBase,
      sourceHealth: [...localBase.sourceHealth, extraSourceHealth("2026-06-10T11:20:00.000Z")],
    };
    const pulledState = {
      ...pulledBase,
      rawSamples: [...pulledBase.rawSamples, extraRawSample("2026-06-10T11:20:00.000Z")],
    };

    const comparison = compareSyncPullAudits(auditLocalMarketState(localState), auditLocalMarketState(pulledState));

    expect(comparison).toMatchObject({
      status: "row_count_delta",
      rowDeltas: {
        rawSamples: 1,
        sourceHealth: -1,
      },
      rowDeltaDirections: {
        marketSnapshots: "matched",
        rawSamples: "pulled_has_more",
        sourceHealth: "local_has_more",
      },
    });
  });

  it("requires investigation when same-hour hashes differ without row count changes", () => {
    const localState = stateAt("2026-06-10T11:15:00.000Z");
    const pulledState = stateAt("2026-06-10T11:15:00.000Z");
    pulledState.snapshots[0] = {
      ...pulledState.snapshots[0],
      priceEx: pulledState.snapshots[0].priceEx + 1,
    };

    const comparison = compareSyncPullAudits(auditLocalMarketState(localState), auditLocalMarketState(pulledState));

    expect(comparison).toMatchObject({
      status: "snapshot_mismatch",
      recommendedAction: "investigate",
      recommendedWriteMode: null,
      latestSnapshotHashMatches: false,
    });
  });

  it("requires investigation when same-hour hashes differ even with row count changes", () => {
    const localState = stateAt("2026-06-10T11:15:00.000Z");
    const pulledState = {
      ...stateAt("2026-06-10T11:15:00.000Z"),
      rawSamples: [...localState.rawSamples, extraRawSample("2026-06-10T11:20:00.000Z")],
    };
    pulledState.snapshots[0] = {
      ...pulledState.snapshots[0],
      priceEx: pulledState.snapshots[0].priceEx + 1,
    };

    const comparison = compareSyncPullAudits(auditLocalMarketState(localState), auditLocalMarketState(pulledState));

    expect(comparison).toMatchObject({
      status: "snapshot_mismatch",
      recommendedAction: "investigate",
      recommendedWriteMode: null,
      latestSnapshotHashMatches: false,
      rowDeltas: {
        rawSamples: 1,
      },
      rowDeltaDirections: {
        rawSamples: "pulled_has_more",
      },
    });
    expect(comparison.notes).toEqual(expect.arrayContaining([
      "Pulled warehouse row counts differ from the local cache.",
      "Latest snapshot hashes differ.",
    ]));
  });
});

describe("runSyncPull", () => {
  it("does not pull when the requested database source is not configured", async () => {
    let pulled = false;
    const result = await runSyncPull({
      source: "remote",
      write: false,
      hasDatabaseUrlForSource: () => false,
      pullMarketState: async () => {
        pulled = true;
        return stateAt("2026-06-10T11:15:00.000Z");
      },
    });

    expect(pulled).toBe(false);
    expect(result).toMatchObject({
      ok: false,
      source: "remote",
      wrote: false,
      errorMessage: "DATABASE_URL is not configured.",
    });
    expect(result.actionItems).toEqual([
      "Set DATABASE_URL for the remote warehouse.",
      "Run npm run cli -- db preflight before retrying sync pull.",
    ]);
    expect(result.commands).toEqual(expect.arrayContaining([
      "npm run cli -- db preflight",
      "npm run cli -- data audit --remote --format markdown",
      "npm run cli -- sync pull --from remote --format markdown",
    ]));
    expect(result.commands).not.toContain("npm run cli -- db migrate");
    expect(JSON.stringify(result)).not.toContain("postgres://");
    expect(JSON.stringify(result)).not.toContain("password");
  });

  it("uses local database recovery guidance when the local sync source is not configured", async () => {
    const result = await runSyncPull({
      source: "local",
      write: false,
      hasDatabaseUrlForSource: () => false,
    });

    expect(result).toMatchObject({
      ok: false,
      source: "local",
      wrote: false,
      errorMessage: "POT_LOCAL_DATABASE_URL is not configured.",
    });
    expect(result.actionItems).toEqual([
      "Set POT_LOCAL_DATABASE_URL in .env.local for the local research warehouse.",
      "Run npm run db:local:config after Docker is available to validate docker-compose.local.yml.",
      "Start local Postgres with npm run db:local:up, then verify it with npm run db:local:ps.",
      "Run npm run cli -- db preflight --local before retrying sync pull.",
    ]);
    expect(result.commands).toEqual(expect.arrayContaining([
      "npm run db:local:config",
      "npm run db:local:up",
      "npm run db:local:ps",
      "npm run cli -- db preflight --local",
      "npm run cli -- data audit --local --format markdown",
      "npm run cli -- sync pull --from local --format markdown",
    ]));
    expect(result.commands).not.toContain("npm run cli -- db migrate --local");
    expect(JSON.stringify(result)).not.toContain("postgres://");
    expect(JSON.stringify(result)).not.toContain("password");
  });

  it("forwards pull window and raw sample limit to the selected warehouse source", async () => {
    let pulledOptions: PullMarketStateOptions | undefined;
    const result = await runSyncPull({
      source: "local",
      write: false,
      league: "Runes of Aldur",
      realm: "poe2",
      since: "2026-06-10T00:00:00.000Z",
      until: "2026-06-11T00:00:00.000Z",
      rawSampleLimit: 200,
      hasDatabaseUrlForSource: () => true,
      pullMarketState: async (options) => {
        pulledOptions = options;
        return stateAt("2026-06-10T11:15:00.000Z");
      },
    });

    expect(result.ok).toBe(true);
    expect(pulledOptions).toMatchObject({
      databaseTarget: "local",
      league: "Runes of Aldur",
      realm: "poe2",
      since: "2026-06-10T00:00:00.000Z",
      until: "2026-06-11T00:00:00.000Z",
      rawSampleLimit: 200,
    });
  });

  it("rejects writes without a local cache reader unless replacement is forced", async () => {
    let pulled = false;
    let wrote = false;
    const result = await runSyncPull({
      source: "remote",
      write: true,
      hasDatabaseUrlForSource: () => true,
      pullMarketState: async () => {
        pulled = true;
        return stateAt("2026-06-10T11:15:00.000Z");
      },
      saveMarketState: async () => {
        wrote = true;
      },
    });

    expect(pulled).toBe(false);
    expect(wrote).toBe(false);
    expect(result).toMatchObject({
      ok: false,
      source: "remote",
      wrote: false,
    });
    expect(result.errorMessage).toContain("sync pull --write requires a local cache reader for write safety");
  });

  it("rejects unsafe replacement when comparison recommends merge", async () => {
    let wrote = false;
    const result = await runSyncPull({
      source: "remote",
      write: true,
      hasDatabaseUrlForSource: () => true,
      pullMarketState: async () => stateAt("2026-06-10T11:15:00.000Z"),
      loadLocalMarketState: async () => stateAt("2026-06-10T10:15:00.000Z"),
      saveMarketState: async () => {
        wrote = true;
      },
    });

    expect(wrote).toBe(false);
    expect(result.ok).toBe(false);
    expect(result.wrote).toBe(false);
    expect(result.comparison).toMatchObject({ status: "pulled_ahead", recommendedWriteMode: "merge" });
    expect(result.errorMessage).toContain("sync pull --write would replace the local cache while comparison recommends merge");
  });

  it("merges pulled warehouse rows with local-only rows when explicitly requested", async () => {
    const savedStates: MarketState[] = [];
    const result = await runSyncPull({
      source: "remote",
      write: true,
      mergeWithLocal: true,
      hasDatabaseUrlForSource: () => true,
      pullMarketState: async () => stateAt("2026-06-10T11:15:00.000Z"),
      loadLocalMarketState: async () => stateAt("2026-06-10T10:15:00.000Z"),
      saveMarketState: async (state) => {
        savedStates.push(state);
      },
    });

    expect(result).toMatchObject({
      ok: true,
      wrote: true,
      writeMode: "merge",
    });
    const mergedState = savedStates[0];
    if (!mergedState) {
      throw new Error("Expected sync pull merge to save the merged state.");
    }
    expect(mergedState.snapshots.length).toBe(fixtureMarketState.snapshots.length * 2);
    expect(result.mergedAudit?.snapshotHours).toEqual([
      "2026-06-10T10:00:00.000Z",
      "2026-06-10T11:00:00.000Z",
    ]);
  });

  it("renders sync pull write safety and row deltas as an audit-ready markdown report", async () => {
    const result = await runSyncPull({
      source: "remote",
      write: false,
      hasDatabaseUrlForSource: () => true,
      pullMarketState: async () => stateAt("2026-06-10T11:15:00.000Z"),
      loadLocalMarketState: async () => stateAt("2026-06-10T10:15:00.000Z"),
    });
    const markdown = syncPullMarkdown(result);

    expect(markdown).toContain("# Sync Pull");
    expect(markdown).toContain("## Write Safety");
    expect(markdown).toContain("| recommended_action | merge |");
    expect(markdown).toContain("| recommended_write_mode | merge |");
    expect(markdown).toContain("| latest_snapshot_delta_minutes | 60 |");
    expect(markdown).toContain("## Row Deltas");
    expect(markdown).toContain("| row_set | pulled_minus_local | direction |");
    expect(markdown).toContain("| market_snapshots | 0 | matched |");
    expect(markdown).toContain("| source_health | 0 | matched |");
    expect(markdown).toContain("## Recommended Next Step");
    expect(markdown).toContain("Use sync pull --write --merge");
    expect(markdown).not.toContain("postgres://");
    expect(markdown).not.toContain("password");
  });

  it("renders sync pull write safety and row deltas as a portable CSV handoff", async () => {
    const result = await runSyncPull({
      source: "remote",
      write: false,
      hasDatabaseUrlForSource: () => true,
      pullMarketState: async () => stateAt("2026-06-10T11:15:00.000Z"),
      loadLocalMarketState: async () => stateAt("2026-06-10T10:15:00.000Z"),
    });
    const csv = syncPullCsv(result);
    const rows = csv.split("\n");

    expect(rows[0]).toBe("row_type,source,section,name,value,status,local_value,pulled_value,merged_value,write_mode,recommended_action,recommended_write_mode,notes,manual_boundary");
    expect(csv).toContain("summary,remote,result,ok,yes,ok");
    expect(csv).toContain("audit,remote,local_before,latest_snapshot_hour,,present,2026-06-10T10:00:00.000Z");
    expect(csv).toContain("audit,remote,pulled,latest_snapshot_hour,,present,,2026-06-10T11:00:00.000Z");
    expect(csv).toContain("comparison,remote,write_safety,recommended_action,merge,pulled_ahead");
    expect(csv).toContain("comparison,remote,snapshot,latest_snapshot_delta_minutes,60,pulled_ahead,2026-06-10T10:00:00.000Z,2026-06-10T11:00:00.000Z");
    expect(csv).toContain("row_delta,remote,rows,marketSnapshots,0,matched");
    expect(csv).toContain("recommendation,remote,next_step,recommended_next_step,Use sync pull --write --merge");
    expect(csv).toContain("research-only; does not execute trades, clicks, orders, or game input");
    expect(csv).not.toContain("# Sync Pull");
    expect(csv).not.toContain("postgres://");
    expect(csv).not.toContain("password");
  });

  it("blocks writes when local cache comparison fails unless force is explicit", async () => {
    let wrote = false;
    const result = await runSyncPull({
      source: "remote",
      write: true,
      hasDatabaseUrlForSource: () => true,
      pullMarketState: async () => stateAt("2026-06-10T11:15:00.000Z"),
      loadLocalMarketState: async () => {
        throw new Error("password authentication failed for postgres://user:secret@example/db");
      },
      saveMarketState: async () => {
        wrote = true;
      },
    });

    expect(wrote).toBe(false);
    expect(result.ok).toBe(false);
    expect(result.wrote).toBe(false);
    expect(result.comparisonErrorMessage).toBe("Postgres pull failed. Check database credentials and permissions.");
    expect(result.errorMessage).toContain("could not compare pulled data to the local cache");
  });

  it("does not force a merge when the local cache cannot be read", async () => {
    let wrote = false;
    const result = await runSyncPull({
      source: "remote",
      write: true,
      mergeWithLocal: true,
      forceWrite: true,
      hasDatabaseUrlForSource: () => true,
      pullMarketState: async () => stateAt("2026-06-10T11:15:00.000Z"),
      loadLocalMarketState: async () => {
        throw new Error("local cache unavailable");
      },
      saveMarketState: async () => {
        wrote = true;
      },
    });

    expect(wrote).toBe(false);
    expect(result).toMatchObject({
      ok: false,
      wrote: false,
      comparisonErrorMessage: "local cache unavailable",
    });
    expect(result.errorMessage).toContain("sync pull --write --merge could not read the local cache");
  });

  it("allows forced replacement after local comparison failure", async () => {
    let wrote = false;
    const result = await runSyncPull({
      source: "remote",
      write: true,
      forceWrite: true,
      hasDatabaseUrlForSource: () => true,
      pullMarketState: async () => stateAt("2026-06-10T11:15:00.000Z"),
      loadLocalMarketState: async () => {
        throw new Error("local cache unavailable");
      },
      saveMarketState: async () => {
        wrote = true;
      },
    });

    expect(wrote).toBe(true);
    expect(result).toMatchObject({
      ok: true,
      wrote: true,
      writeMode: "replace",
      comparisonErrorMessage: "local cache unavailable",
    });
  });
});

describe("syncPullErrorMessage", () => {
  it("redacts database URLs without hiding non-secret diagnostics", () => {
    const message = syncPullErrorMessage(new Error("connect failed: postgres://user:secret@example/db?sslmode=require"));

    expect(message).toBe("connect failed: [redacted database url]");
    expect(message).not.toContain("secret");
    expect(message).not.toContain("example/db");
  });

  it("collapses credential failures to a generic operator action", () => {
    expect(syncPullErrorMessage(new Error("password authentication failed for user pot"))).toBe(
      "Postgres pull failed. Check database credentials and permissions.",
    );
  });
});
