import { describe, expect, it } from "vitest";
import { auditLocalMarketState, compareLocalToDatabase } from "@/lib/db/audit";
import {
  assetRowsFromMarketState,
  canonicalAssetId,
  marketSnapshotRowsFromState,
  rawSampleHash,
  snapshotHour,
} from "@/lib/db/marketRows";
import { buildMigrationPlan, type DatabaseStatus, type Queryable } from "@/lib/db/migrations";
import { persistMarketStateWithClient } from "@/lib/db/postgresStore";
import { MIGRATIONS, REQUIRED_TABLES } from "@/lib/db/schema";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { toPublicDatabaseStatus } from "@/lib/ingestion/status";

class RecordingClient implements Queryable {
  queries: string[] = [];

  async query<T = Record<string, unknown>>(sql: string): Promise<{ rows: T[]; rowCount: number | null }> {
    this.queries.push(sql);
    if (sql.includes("SELECT id FROM pot_schema_migrations")) {
      return { rows: [{ id: MIGRATIONS[0].id }] as T[], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  }
}

function databaseStatus(overrides: Partial<DatabaseStatus>): DatabaseStatus {
  return {
    configured: true,
    maskedUrl: "postgres://****:****@db.example.test/pot",
    connected: true,
    migrations: buildMigrationPlan(new Set([MIGRATIONS[0].id])),
    overview: {
      tableCount: REQUIRED_TABLES.length,
      missingTables: [],
      marketSnapshotRows: fixtureMarketState.snapshots.length,
      exchangePairRows: fixtureMarketState.exchangeEdges.length,
      rawSampleRows: fixtureMarketState.rawSamples.length,
      latestSnapshotHour: auditLocalMarketState(fixtureMarketState).snapshotHours[0],
    },
    ...overrides,
  };
}

describe("Postgres warehouse foundation", () => {
  it("defines the required Phase 1 warehouse tables in migrations", () => {
    const sql = MIGRATIONS.map((migration) => migration.sql).join("\n");

    for (const table of REQUIRED_TABLES) {
      expect(sql).toContain(`CREATE TABLE IF NOT EXISTS ${table}`);
    }
    expect(sql).toContain("PRIMARY KEY (source_id, league, realm, asset_id, snapshot_hour)");
    expect(sql).toContain("PRIMARY KEY (source_id, league, realm, from_asset_id, to_asset_id, snapshot_hour)");
  });

  it("marks unapplied and applied migrations deterministically", () => {
    expect(buildMigrationPlan(new Set()).every((migration) => !migration.applied)).toBe(true);
    expect(buildMigrationPlan(new Set([MIGRATIONS[0].id]))[0]).toMatchObject({
      id: MIGRATIONS[0].id,
      applied: true,
    });
  });

  it("normalizes snapshot timestamps to idempotent hourly keys", () => {
    expect(snapshotHour("2026-06-09T03:47:51.123Z")).toBe("2026-06-09T03:00:00.000Z");
    expect(() => snapshotHour("not-a-date")).toThrow("Invalid snapshot timestamp");
  });

  it("builds stable canonical asset ids and de-duplicates assets", () => {
    const rows = assetRowsFromMarketState(fixtureMarketState);
    const ids = rows.map((row) => row.canonicalAssetId);

    expect(canonicalAssetId("POE2 Scout", "Divine Orb")).toBe("poe2-scout:divine-orb");
    expect(rows.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    expect(rows.every((row) => row.normalizedName === row.normalizedName.toLowerCase())).toBe(true);
  });

  it("turns market snapshots into Postgres-compatible hourly rows", () => {
    const rows = marketSnapshotRowsFromState(fixtureMarketState);
    const first = rows[0];

    expect(rows.length).toBe(fixtureMarketState.snapshots.length);
    expect(first.snapshotHour.endsWith(":00:00.000Z")).toBe(true);
    expect(first.canonicalAssetId).toContain(":");
    expect(first.rawJson).toHaveProperty("sourcePriceFields");
  });

  it("hashes raw samples by traceable source fields", () => {
    const sample = fixtureMarketState.rawSamples[0];
    const sameHash = rawSampleHash({ ...sample });
    const changedHash = rawSampleHash({ ...sample, endpoint: `${sample.endpoint}?changed=1` });

    expect(rawSampleHash(sample)).toBe(sameHash);
    expect(rawSampleHash(sample)).not.toBe(changedHash);
  });

  it("audits local cache row counts without a database connection", () => {
    const audit = auditLocalMarketState(fixtureMarketState);

    expect(audit.marketSnapshots).toBe(fixtureMarketState.snapshots.length);
    expect(audit.exchangePairs).toBe(fixtureMarketState.exchangeEdges.length);
    expect(audit.rawSamples).toBe(fixtureMarketState.rawSamples.length);
    expect(Object.keys(audit.sourceStatuses).length).toBe(fixtureMarketState.sourceHealth.length);
  });

  it("classifies local and remote audit posture without exposing database details", () => {
    const local = auditLocalMarketState(fixtureMarketState);
    const localLatest = local.snapshotHours[local.snapshotHours.length - 1];

    expect(compareLocalToDatabase(local, databaseStatus({
      configured: false,
      maskedUrl: null,
      connected: false,
      overview: null,
    })).status).toBe("not_configured");
    expect(compareLocalToDatabase(local, databaseStatus({
      overview: {
        tableCount: 1,
        missingTables: ["assets"],
        marketSnapshotRows: null,
        exchangePairRows: null,
        rawSampleRows: null,
        latestSnapshotHour: null,
      },
    })).status).toBe("schema_incomplete");
    expect(compareLocalToDatabase(local, databaseStatus({
      overview: {
        tableCount: REQUIRED_TABLES.length,
        missingTables: [],
        marketSnapshotRows: local.marketSnapshots - 1,
        exchangePairRows: local.exchangePairs,
        rawSampleRows: local.rawSamples,
        latestSnapshotHour: localLatest,
      },
    })).status).toBe("behind_local");
    expect(compareLocalToDatabase(local, databaseStatus({
      overview: {
        tableCount: REQUIRED_TABLES.length,
        missingTables: [],
        marketSnapshotRows: local.marketSnapshots,
        exchangePairRows: local.exchangePairs,
        rawSampleRows: local.rawSamples,
        latestSnapshotHour: localLatest,
      },
    }))).toMatchObject({
      status: "in_sync",
      localLatestSnapshotHour: localLatest,
      remoteLatestSnapshotHour: localLatest,
      latestSnapshotDeltaMinutes: 0,
    });
  });

  it("uses deterministic upsert statements for repeated market state persistence", async () => {
    const firstClient = new RecordingClient();
    const secondClient = new RecordingClient();

    const first = await persistMarketStateWithClient(firstClient, fixtureMarketState, "manual");
    const second = await persistMarketStateWithClient(secondClient, fixtureMarketState, "manual");
    const firstSql = firstClient.queries.join("\n");

    expect(second).toEqual(first);
    expect(first.runId).toContain(fixtureMarketState.refreshedAt);
    expect(first.marketSnapshots).toBe(fixtureMarketState.snapshots.length);
    expect(first.exchangePairs).toBe(fixtureMarketState.exchangeEdges.length);
    expect(firstSql).toContain("ON CONFLICT (source_id, league, realm, asset_id, snapshot_hour)");
    expect(firstSql).toContain("ON CONFLICT (source_id, league, realm, from_asset_id, to_asset_id, snapshot_hour)");
    expect(firstSql).toContain("ON CONFLICT (sample_hash) DO NOTHING");
  });

  it("redacts database details from public ingestion status", () => {
    const status = toPublicDatabaseStatus({
      configured: true,
      maskedUrl: "postgres://****:****@db.example.test/pot",
      connected: false,
      migrations: [
        { id: "a", title: "applied", applied: true },
        { id: "b", title: "pending", applied: false },
      ],
      overview: null,
      errorMessage: "password authentication failed for user pot",
    });

    expect(status).toEqual({
      configured: true,
      connected: false,
      migrationsApplied: 1,
      migrationsPending: 1,
      overview: null,
      errorMessage: "Database status unavailable.",
    });
    expect(JSON.stringify(status)).not.toContain("password");
    expect(JSON.stringify(status)).not.toContain("db.example.test");
  });
});
