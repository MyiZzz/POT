import { describe, expect, it } from "vitest";
import { auditLocalMarketState, compareLocalToDatabase } from "@/lib/db/audit";
import { buildMigrationPlan, type DatabaseStatus, type MigrationDryRunResult } from "@/lib/db/migrations";
import { MIGRATIONS } from "@/lib/db/schema";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { buildIngestionDryRunSummary } from "@/lib/ingestion/dryRun";
import { buildPhase1VerificationReport, phase1VerificationMarkdown } from "@/lib/ingestion/phase1Verification";
import { buildCronReadiness } from "@/lib/ingestion/status";

function databaseStatus(target: "remote" | "local"): DatabaseStatus {
  return {
    target,
    envVar: target === "remote" ? "DATABASE_URL" : "POT_LOCAL_DATABASE_URL",
    configured: false,
    maskedUrl: null,
    connected: false,
    migrations: buildMigrationPlan(new Set()),
    overview: null,
  };
}

function migrationDryRun(target: "remote" | "local"): MigrationDryRunResult {
  return {
    dryRun: true,
    target,
    envVar: target === "remote" ? "DATABASE_URL" : "POT_LOCAL_DATABASE_URL",
    configured: false,
    maskedUrl: null,
    connectionRequired: false,
    appliedStateKnown: false,
    migrations: MIGRATIONS.map((migration) => ({ ...migration })),
  };
}

describe("Phase 1 verification report", () => {
  it("reports local evidence while keeping missing warehouse requirements blocked", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const local = auditLocalMarketState(fixtureMarketState);
    const report = buildPhase1VerificationReport({
      generatedAt: "2026-06-07T10:30:00.000Z",
      sourceHealth: fixtureMarketState.sourceHealth,
      ingestionDryRun: buildIngestionDryRunSummary(fixtureMarketState),
      migrationDryRuns: {
        remote: migrationDryRun("remote"),
        local: migrationDryRun("local"),
      },
      audit: {
        local,
        databaseTargets: {
          remote: {
            database: remoteDatabase,
            comparison: compareLocalToDatabase(local, remoteDatabase),
          },
          local: {
            database: localDatabase,
            comparison: compareLocalToDatabase(local, localDatabase),
          },
        },
      },
      cron: buildCronReadiness(remoteDatabase),
    });

    expect(report.ok).toBe(false);
    expect(report.checks.find((check) => check.id === "ingestion_dry_run")).toMatchObject({ status: "pass" });
    expect(report.checks.find((check) => check.id === "migration_schema_contract")).toMatchObject({ status: "pass" });
    expect(report.checks.find((check) => check.id === "idempotent_upsert_test")).toMatchObject({ status: "warning" });
    expect(report.checks.find((check) => check.id === "row_count_audit")).toMatchObject({ status: "pass" });
    expect(report.checks.find((check) => check.id === "latest_snapshot_audit")).toMatchObject({ status: "pass" });
    expect(report.checks.find((check) => check.id === "local_cache_freshness")).toMatchObject({ status: "pass" });
    expect(report.checks.find((check) => check.id === "remote_sync_audit")).toMatchObject({ status: "blocked" });
    expect(report.checks.find((check) => check.id === "local_sync_audit")).toMatchObject({ status: "blocked" });
    expect(report.checks.find((check) => check.id === "refresh_endpoint_protection")).toMatchObject({ status: "pass" });
    expect(report.checks.find((check) => check.id === "cron_readiness")?.actionItems).toContain(
      "Set DATABASE_URL in the Vercel production environment.",
    );
    expect(phase1VerificationMarkdown(report)).toContain("# Phase 1 Verification");
    expect(phase1VerificationMarkdown(report)).toContain("## Migration schema contract");
    expect(phase1VerificationMarkdown(report)).toContain("## Refresh endpoint protection");
  });

  it("blocks when migration dry-run SQL no longer creates the required warehouse schema", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const local = auditLocalMarketState(fixtureMarketState);
    const brokenMigration = {
      ...migrationDryRun("remote"),
      migrations: [
        {
          id: "0001_broken",
          title: "Broken warehouse schema",
          sql: "CREATE TABLE IF NOT EXISTS assets (canonical_asset_id text PRIMARY KEY);",
        },
      ],
    };
    const report = buildPhase1VerificationReport({
      generatedAt: "2026-06-07T10:30:00.000Z",
      sourceHealth: fixtureMarketState.sourceHealth,
      ingestionDryRun: buildIngestionDryRunSummary(fixtureMarketState),
      migrationDryRuns: {
        remote: brokenMigration,
        local: migrationDryRun("local"),
      },
      audit: {
        local,
        databaseTargets: {
          remote: {
            database: remoteDatabase,
            comparison: compareLocalToDatabase(local, remoteDatabase),
          },
          local: {
            database: localDatabase,
            comparison: compareLocalToDatabase(local, localDatabase),
          },
        },
      },
      cron: buildCronReadiness(remoteDatabase),
    });

    const check = report.checks.find((item) => item.id === "migration_schema_contract");
    expect(check).toMatchObject({ status: "blocked" });
    expect(check?.evidence.join(" ")).toContain("market_snapshots_hourly");
    expect(check?.evidence).toContain("hourly snapshot unique key: no");
    expect(check?.actionItems).toContain("Update src/lib/db/schema.ts so migrations create every required Phase 1 warehouse table.");
  });

  it("accepts bounded unit-test evidence for the idempotent upsert gate", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const local = auditLocalMarketState(fixtureMarketState);
    const report = buildPhase1VerificationReport({
      generatedAt: "2026-06-07T10:30:00.000Z",
      sourceHealth: fixtureMarketState.sourceHealth,
      ingestionDryRun: buildIngestionDryRunSummary(fixtureMarketState),
      migrationDryRuns: {
        remote: migrationDryRun("remote"),
        local: migrationDryRun("local"),
      },
      unitTestEvidence: {
        command: "npm.cmd test -- tests/unit/db.test.ts tests/unit/phaseVerification.test.ts",
        exitCode: 0,
        passed: true,
        summary: ["Test Files 2 passed (2)", "Tests 36 passed (36)"],
      },
      audit: {
        local,
        databaseTargets: {
          remote: {
            database: remoteDatabase,
            comparison: compareLocalToDatabase(local, remoteDatabase),
          },
          local: {
            database: localDatabase,
            comparison: compareLocalToDatabase(local, localDatabase),
          },
        },
      },
      cron: buildCronReadiness(remoteDatabase),
    });

    const check = report.checks.find((item) => item.id === "idempotent_upsert_test");
    expect(check).toMatchObject({ status: "pass" });
    expect(check?.evidence.join(" ")).toContain("Test Files 2 passed");
    expect(report.summary.warning).toBe(0);
  });

  it("warns when the saved local cache is older than the near-hourly target", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const local = auditLocalMarketState(fixtureMarketState);
    const report = buildPhase1VerificationReport({
      generatedAt: "2026-06-07T12:45:00.000Z",
      sourceHealth: fixtureMarketState.sourceHealth,
      ingestionDryRun: buildIngestionDryRunSummary(fixtureMarketState),
      migrationDryRuns: {
        remote: migrationDryRun("remote"),
        local: migrationDryRun("local"),
      },
      unitTestEvidence: {
        command: "npm.cmd test -- tests/unit/db.test.ts tests/unit/phaseVerification.test.ts",
        exitCode: 0,
        passed: true,
        summary: ["Test Files 2 passed (2)", "Tests 36 passed (36)"],
      },
      audit: {
        local,
        databaseTargets: {
          remote: {
            database: remoteDatabase,
            comparison: compareLocalToDatabase(local, remoteDatabase),
          },
          local: {
            database: localDatabase,
            comparison: compareLocalToDatabase(local, localDatabase),
          },
        },
      },
      cron: buildCronReadiness(remoteDatabase),
    });

    const check = report.checks.find((item) => item.id === "local_cache_freshness");
    expect(check).toMatchObject({ status: "warning" });
    expect(check?.evidence).toEqual(expect.arrayContaining([
      "status: stale",
      "age minutes: 165",
      "stale by minutes: 105",
    ]));
    expect(report.cacheFreshness.status).toBe("stale");
    expect(phase1VerificationMarkdown(report)).toContain("## Local cache freshness");
  });
});
