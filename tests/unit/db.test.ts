import { describe, expect, it } from "vitest";
import { auditLocalMarketState } from "@/lib/db/audit";
import {
  assetRowsFromMarketState,
  canonicalAssetId,
  marketSnapshotRowsFromState,
  rawSampleHash,
  snapshotHour,
} from "@/lib/db/marketRows";
import { buildMigrationPlan } from "@/lib/db/migrations";
import { MIGRATIONS, REQUIRED_TABLES } from "@/lib/db/schema";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";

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
});
