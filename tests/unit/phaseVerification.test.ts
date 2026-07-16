import { describe, expect, it } from "vitest";
import { auditLocalMarketState, compareLocalToDatabase } from "@/lib/db/audit";
import { buildMigrationPlan, migrationSqlSha256, migrationStatementCount, type DatabaseStatus, type MigrationDryRunResult } from "@/lib/db/migrations";
import { MIGRATIONS } from "@/lib/db/schema";
import { fixtureMarketState } from "@/lib/fixtures/demoMarket";
import { buildDeploymentEnvAudit, diagnoseDeploymentGithubWorkflowFailureLog } from "@/lib/ingestion/deploymentEnvAudit";
import { buildIngestionDryRunSummary } from "@/lib/ingestion/dryRun";
import { buildGithubActionsSchedulerAudit, diagnoseGithubActionsFailureLog, parseGithubActionsRuns } from "@/lib/ingestion/githubActionsScheduler";
import { buildPhase1ApiSurfaceEvidence, buildPhase1VerificationReport, phase1VerificationCsv, phase1VerificationMarkdown, type Phase1ApiSurfaceEvidence, type Phase1LocalRuntimeEvidence } from "@/lib/ingestion/phase1Verification";
import { PHASE1_UNIT_COVERAGE_NOTES, PHASE1_UNIT_TEST_FILES } from "@/lib/ingestion/phase1UnitSuite";
import { buildCronReadiness } from "@/lib/ingestion/status";

const validVercelConfig = {
  crons: [
    {
      path: "/api/cron/refresh",
      schedule: "0 * * * *",
    },
  ],
};

const validVercelProject = {
  projectId: "prj_example",
  orgId: "team_example",
  projectName: "pot",
};

const requiredGithubSecrets = ["CRON_SECRET", "REFRESH_URL", "VERCEL_TOKEN"];
const requiredGithubVariables = ["VERCEL_ORG_ID", "VERCEL_PROJECT_ID"];
const readyGithubVariables = [...requiredGithubVariables, "REQUIRE_POSTGRES_REFRESH"];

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
    migrations: MIGRATIONS.map((migration) => ({
      ...migration,
      sqlSha256: migrationSqlSha256(migration.sql),
      statementCount: migrationStatementCount(migration.sql),
    })),
  };
}

const localSetup = {
  composeFilePresent: true,
  composeServiceName: "pot-postgres",
  composeLocalhostPort: true,
  envExampleLocalUrl: true,
  scripts: {
    up: true,
    down: true,
    ps: true,
    config: true,
  },
  docs: {
    readme: true,
    deployment: true,
  },
};

const localRuntimeReady: Phase1LocalRuntimeEvidence = {
  status: "ready",
  composeFilePresent: true,
  dockerCliAvailable: true,
  dockerComposeAvailable: true,
  composeConfigValid: true,
  commands: {
    config: "npm run db:local:config",
    up: "npm run db:local:up",
    ps: "npm run db:local:ps",
    down: "npm run db:local:down",
  },
};

const localRuntimeMissingDocker: Phase1LocalRuntimeEvidence = {
  ...localRuntimeReady,
  status: "missing_docker",
  dockerCliAvailable: false,
  dockerComposeAvailable: false,
  composeConfigValid: null,
};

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

    expect(report.checks.map((item) => item.id).join(",")).toBe("source_validation,ingestion_dry_run,remote_migration_dry_run,local_migration_dry_run,migration_schema_contract,market_persistence_contract,history_persistence_contract,strategy_research_contract,quant_backtest_contract,asset_identity_contract,ingestion_run_audit_contract,source_observability_contract,row_count_audit,latest_snapshot_audit,raw_sample_audit,local_cache_freshness,file_cache_temp_files,remote_sync_audit,local_sync_audit,degraded_source_handling,web_api_surface_contract,refresh_endpoint_protection,deployment_evidence_required,github_actions_scheduler,cron_readiness,idempotent_upsert_test");
    expect(report.ok).toBe(false);
    expect(report.checks.find((check) => check.id === "ingestion_dry_run")).toMatchObject({ status: "pass" });
    expect(report.checks.find((check) => check.id === "migration_schema_contract")).toMatchObject({ status: "pass" });
    expect(report.checks.find((check) => check.id === "market_persistence_contract")).toMatchObject({ status: "pass" });
    expect(report.checks.find((check) => check.id === "history_persistence_contract")).toMatchObject({ status: "pass" });
    expect(report.checks.find((check) => check.id === "strategy_research_contract")).toMatchObject({ status: "pass" });
    expect(report.checks.find((check) => check.id === "quant_backtest_contract")).toMatchObject({ status: "pass" });
    expect(report.checks.find((check) => check.id === "asset_identity_contract")).toMatchObject({ status: "pass" });
    expect(report.checks.find((check) => check.id === "ingestion_run_audit_contract")).toMatchObject({ status: "pass" });
    expect(report.checks.find((check) => check.id === "source_observability_contract")).toMatchObject({ status: "pass" });
    expect(report.checks.find((check) => check.id === "web_api_surface_contract")).toMatchObject({ status: "pass" });
    expect(report.checks.find((check) => check.id === "idempotent_upsert_test")).toMatchObject({ status: "blocked" });
    expect(report.checks.find((check) => check.id === "idempotent_upsert_test")?.actionItems).toContain(
      "Run npm run cli -- phase verify --refresh-cache --include-unit-tests --format markdown before checkpointing Phase 1 changes.",
    );
    expect(report.checks.find((check) => check.id === "row_count_audit")).toMatchObject({ status: "pass" });
    expect(report.checks.find((check) => check.id === "latest_snapshot_audit")).toMatchObject({ status: "pass" });
    expect(report.checks.find((check) => check.id === "local_cache_freshness")).toMatchObject({ status: "pass" });
    expect(report.checks.find((check) => check.id === "remote_sync_audit")).toMatchObject({ status: "blocked" });
    expect(report.checks.find((check) => check.id === "local_sync_audit")).toMatchObject({ status: "blocked" });
    expect(report.checks.find((check) => check.id === "deployment_evidence_required")).toMatchObject({
      status: "blocked",
      evidence: ["missing evidence: production deployment smoke, deployment environment audit"],
    });
    expect(report.checks.find((check) => check.id === "deployment_evidence_required")?.actionItems).toContain(
      "Run phase verify with --production-url or POT_PRODUCTION_URL and --include-env before treating full Phase 1 as ready.",
    );
    expect(report.checks.find((check) => check.id === "github_actions_scheduler")).toMatchObject({
      status: "blocked",
      evidence: ["scheduler evidence: missing"],
    });
    expect(report.checks.find((check) => check.id === "github_actions_scheduler")?.actionItems).toContain(
      "Run phase verify with --include-scheduler before treating full Phase 1 as ready.",
    );
    expect(report.checks.find((check) => check.id === "local_sync_audit")?.actionItems).toEqual(expect.arrayContaining([
      "Set POT_LOCAL_DATABASE_URL in .env.local for the local research warehouse.",
      "Run npm run db:local:config after Docker is available to validate docker-compose.local.yml.",
      "Start local Postgres with npm run db:local:up, then verify it with npm run db:local:ps.",
    ]));
    expect(report.checks.find((check) => check.id === "refresh_endpoint_protection")).toMatchObject({ status: "pass" });
    expect(report.checks.find((check) => check.id === "cron_readiness")?.actionItems).toContain(
      "Set DATABASE_URL in the Vercel production environment.",
    );
    expect(report.notes.join(" ")).toContain("--production-url, POT_PRODUCTION_URL, or REFRESH_URL to include production deployment evidence");
    expect(report.notes.join(" ")).toContain("--include-env to include Vercel/GitHub deployment environment configuration evidence");
    expect(phase1VerificationMarkdown(report)).toContain("# Phase 1 Verification");
    expect(phase1VerificationMarkdown(report)).toContain("## Migration schema contract");
    expect(phase1VerificationMarkdown(report)).toContain("## Market persistence contract");
    expect(phase1VerificationMarkdown(report)).toContain("## History persistence contract");
    expect(phase1VerificationMarkdown(report)).toContain("## Strategy research contract");
    expect(phase1VerificationMarkdown(report)).toContain("## Quant and backtest contract");
    expect(phase1VerificationMarkdown(report)).toContain("## Asset identity contract");
    expect(phase1VerificationMarkdown(report)).toContain("## Ingestion run audit contract");
    expect(phase1VerificationMarkdown(report)).toContain("## Source observability contract");
    expect(phase1VerificationMarkdown(report)).toContain("## Web API surface contract");
    expect(phase1VerificationMarkdown(report)).toContain("## Refresh endpoint protection");
    expect(phase1VerificationMarkdown(report)).toContain(`source health rows: ${local.sourceHealth}`);
    expect(phase1VerificationMarkdown(report)).toContain("raw sample sources: poe2db:1, poe2scout:1");
    expect(phase1VerificationMarkdown(report)).toContain("primary source raw samples: yes");
    expect(phase1VerificationMarkdown(report)).toContain("sources without raw samples: poe_ninja");
    expect(phase1VerificationMarkdown(report)).toContain("source health row delta: unavailable (unknown)");

    const databaseUrl = ["postgres", "://example.invalid/pot"].join("");
    const alternateDatabaseUrl = ["postgresql", "://example.invalid/pot"].join("");
    const tokenValue = ["token", "=abc123"].join("");
    const secretValue = ["secret", "=abc123"].join("");
    const csv = phase1VerificationCsv({
      ...report,
      notes: [...report.notes, `DATABASE_URL=${databaseUrl} ${tokenValue}`],
      checks: [
        {
          ...report.checks[0],
          evidence: [...report.checks[0].evidence, alternateDatabaseUrl],
          actionItems: [...report.checks[0].actionItems, secretValue],
        },
        ...report.checks.slice(1),
      ],
    });
    expect(csv.split("\n")[0]).toBe("row_type,id,label,status,summary,evidence,action_items,generated_at,league,realm,scope,ok,pass,warning,blocked,notes,manual_boundary");
    expect(csv).toContain("summary,phase_1_verification,Phase 1 Verification,blocked");
    expect(csv).toContain("check,migration_schema_contract,Migration schema contract,pass");
    expect(csv).toContain("research-only; does not execute trades");
    expect(csv).toContain("[redacted database url]");
    expect(csv).toContain(["token", "=[redacted]"].join(""));
    expect(csv).toContain(["secret", "=[redacted]"].join(""));
    expect(csv).not.toContain(databaseUrl);
    expect(csv).not.toContain(alternateDatabaseUrl);
  });

  it("blocks ingestion dry-run evidence when primary raw samples are missing", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const dryRun = buildIngestionDryRunSummary(fixtureMarketState);
    const local = auditLocalMarketState(fixtureMarketState);
    const report = buildPhase1VerificationReport({
      generatedAt: "2026-06-07T10:30:00.000Z",
      sourceHealth: fixtureMarketState.sourceHealth,
      ingestionDryRun: {
        ...dryRun,
        audit: {
          ...dryRun.audit,
          rawSampleSourceCounts: { poe_ninja: dryRun.audit.rawSamples },
        },
      },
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

    const check = report.checks.find((item) => item.id === "ingestion_dry_run");
    expect(check).toMatchObject({ status: "blocked" });
    expect(check?.evidence).toContain("primary source raw samples: no");
    expect(check?.actionItems.join(" ")).toContain("POE2Scout raw sample output");
  });

  it("includes dry-run source notes in degraded source handling evidence", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const degradedState = {
      ...fixtureMarketState,
      sourceHealth: fixtureMarketState.sourceHealth.map((health) =>
        health.sourceId === "poe2scout"
          ? {
              ...health,
              status: "degraded" as const,
              errorMessage: "Category discovery fell back to the built-in list.",
            }
          : health,
      ),
      notes: [
        "POE2 Scout categories failed: Items categories endpoint failed; falling back to built-in categories.",
        "POE2 Scout snapshot pairs failed: timeout.",
      ],
    };
    const local = auditLocalMarketState(degradedState);
    const report = buildPhase1VerificationReport({
      generatedAt: "2026-06-07T10:30:00.000Z",
      sourceHealth: degradedState.sourceHealth,
      ingestionDryRun: buildIngestionDryRunSummary(degradedState),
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
    const check = report.checks.find((item) => item.id === "degraded_source_handling");
    const markdown = phase1VerificationMarkdown(report);

    expect(check).toMatchObject({ status: "pass" });
    expect(check?.evidence).toContain("poe2scout: degraded");
    expect(check?.evidence).toContain("source note: POE2 Scout categories failed: Items categories endpoint failed; falling back to built-in categories.");
    expect(check?.evidence).toContain("source note: POE2 Scout snapshot pairs failed: timeout.");
    expect(markdown).toContain("## Degraded source handling");
    expect(markdown).toContain("- source note: POE2 Scout categories failed: Items categories endpoint failed; falling back to built-in categories.");
  });

  it("blocks degraded source handling when source health rows are missing", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const stateWithoutSourceHealth = {
      ...fixtureMarketState,
      sourceHealth: [],
    };
    const local = auditLocalMarketState(stateWithoutSourceHealth);
    const report = buildPhase1VerificationReport({
      generatedAt: "2026-06-07T10:30:00.000Z",
      sourceHealth: stateWithoutSourceHealth.sourceHealth,
      ingestionDryRun: buildIngestionDryRunSummary(stateWithoutSourceHealth),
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
    const check = report.checks.find((item) => item.id === "degraded_source_handling");

    expect(check).toMatchObject({ status: "blocked" });
    expect(check?.evidence).toContain("source health rows: 0");
    expect(check?.actionItems.join(" ")).toContain("source health rows");
  });

  it("blocks source validation when primary source health is missing", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const stateWithoutPrimarySourceHealth = {
      ...fixtureMarketState,
      sourceHealth: fixtureMarketState.sourceHealth.filter((health) => health.sourceId !== "poe2scout"),
    };
    const local = auditLocalMarketState(stateWithoutPrimarySourceHealth);
    const report = buildPhase1VerificationReport({
      generatedAt: "2026-06-07T10:30:00.000Z",
      sourceHealth: stateWithoutPrimarySourceHealth.sourceHealth,
      ingestionDryRun: buildIngestionDryRunSummary(stateWithoutPrimarySourceHealth),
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
    const check = report.checks.find((item) => item.id === "source_validation");

    expect(check).toMatchObject({ status: "blocked" });
    expect(check?.summary).toContain("poe2scout");
    expect(check?.evidence).toContain("poe_ninja: degraded");
    expect(check?.actionItems.join(" ")).toContain("sources validate");
    expect(check?.actionItems.join(" ")).toContain("poe2scout");
  });

  it("warns when primary source validation is degraded", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const stateWithPrimarySourceDegraded = {
      ...fixtureMarketState,
      sourceHealth: fixtureMarketState.sourceHealth.map((health) =>
        health.sourceId === "poe2scout"
          ? {
              ...health,
              status: "degraded" as const,
              errorMessage: "POE2Scout category validation fell back to cached metadata.",
            }
          : health,
      ),
    };
    const local = auditLocalMarketState(stateWithPrimarySourceDegraded);
    const report = buildPhase1VerificationReport({
      generatedAt: "2026-06-07T10:30:00.000Z",
      sourceHealth: stateWithPrimarySourceDegraded.sourceHealth,
      ingestionDryRun: buildIngestionDryRunSummary(stateWithPrimarySourceDegraded),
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
    const check = report.checks.find((item) => item.id === "source_validation");

    expect(check).toMatchObject({ status: "warning" });
    expect(check?.summary).toContain("poe2scout");
    expect(check?.summary).toContain("degraded");
    expect(check?.evidence).toContain("poe2scout: degraded");
    expect(check?.actionItems.join(" ")).toContain("POE2Scout category validation fell back to cached metadata.");
  });

  it("blocks source validation when primary source is down", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const stateWithPrimarySourceDown = {
      ...fixtureMarketState,
      sourceHealth: fixtureMarketState.sourceHealth.map((health) =>
        health.sourceId === "poe2scout"
          ? {
              ...health,
              status: "down" as const,
              errorMessage: "POE2Scout validation failed.",
            }
          : health,
      ),
    };
    const local = auditLocalMarketState(stateWithPrimarySourceDown);
    const report = buildPhase1VerificationReport({
      generatedAt: "2026-06-07T10:30:00.000Z",
      sourceHealth: stateWithPrimarySourceDown.sourceHealth,
      ingestionDryRun: buildIngestionDryRunSummary(stateWithPrimarySourceDown),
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
    const check = report.checks.find((item) => item.id === "source_validation");

    expect(check).toMatchObject({ status: "blocked" });
    expect(check?.summary).toContain("poe2scout");
    expect(check?.summary).toContain("down");
    expect(check?.evidence).toContain("poe2scout: down");
    expect(check?.actionItems.join(" ")).toContain("POE2Scout validation failed.");
  });

  it("includes dry-run notes when ingestion dry-run evidence is incomplete", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const incompleteState = {
      ...fixtureMarketState,
      exchangeEdges: [],
      notes: [
        "POE2 Scout SnapshotPairs failed: fetch failed.",
        "POE2 Scout skipped exchange reconstruction because no pair rows were usable.",
      ],
    };
    const local = auditLocalMarketState(incompleteState);
    const report = buildPhase1VerificationReport({
      generatedAt: "2026-06-07T10:30:00.000Z",
      sourceHealth: incompleteState.sourceHealth,
      ingestionDryRun: buildIngestionDryRunSummary(incompleteState),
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
    const check = report.checks.find((item) => item.id === "ingestion_dry_run");
    const markdown = phase1VerificationMarkdown(report);

    expect(check).toMatchObject({ status: "blocked" });
    expect(check?.evidence).toContain("exchange pairs: 0");
    expect(check?.evidence).toContain("dry-run note: POE2 Scout SnapshotPairs failed: fetch failed.");
    expect(check?.evidence).toContain("dry-run note: POE2 Scout skipped exchange reconstruction because no pair rows were usable.");
    expect(markdown).toContain("- dry-run note: POE2 Scout SnapshotPairs failed: fetch failed.");
  });

  it("blocks when required Web API route coverage regresses", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const local = auditLocalMarketState(fixtureMarketState);
    const currentApiSurface = buildPhase1ApiSurfaceEvidence();
    const regressedApiSurface: Phase1ApiSurfaceEvidence = {
      routes: currentApiSurface.routes.map((route) => {
        if (route.path === "/api/quant") {
          return { ...route, present: false, exportedMethods: [], detectedFormats: [], protected: false };
        }
        if (route.path === "/api/market") {
          return { ...route, detectedFormats: route.detectedFormats.filter((format) => format !== "csv") };
        }
        if (route.path === "/api/backtest" || route.path === "/api/strategies/[id]" || route.path === "/api/market/[assetId]") {
          return { ...route, detectedFormats: route.detectedFormats.filter((format) => format !== "csv") };
        }
        if (route.path === "/api/cron/refresh") {
          return { ...route, protected: false };
        }
        return route;
      }),
    };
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
      apiSurface: regressedApiSurface,
    });
    const check = report.checks.find((item) => item.id === "web_api_surface_contract");

    expect(check).toMatchObject({ status: "blocked" });
    expect(check?.evidence.join(" ")).toContain("quant signals: /api/quant; route file: missing");
    expect(check?.actionItems).toContain("Add quant signals route at src/app/api/quant/route.ts.");
    expect(check?.actionItems).toContain("Update src/app/api/market/route.ts for csv output.");
    expect(check?.actionItems).toContain("Update src/app/api/market/[assetId]/route.ts for csv output.");
    expect(check?.actionItems).toContain("Update src/app/api/backtest/route.ts for csv output.");
    expect(check?.actionItems).toContain("Update src/app/api/strategies/[id]/route.ts for csv output.");
    expect(check?.actionItems).toContain("Update src/app/api/cron/refresh/route.ts for refresh protection.");
  });

  it("can scope verification to local cache and local warehouse checks", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const local = auditLocalMarketState(fixtureMarketState);
    const report = buildPhase1VerificationReport({
      scope: "local",
      generatedAt: "2026-06-07T10:30:00.000Z",
      sourceHealth: fixtureMarketState.sourceHealth,
      ingestionDryRun: buildIngestionDryRunSummary(fixtureMarketState),
      migrationDryRuns: {
        remote: migrationDryRun("remote"),
        local: migrationDryRun("local"),
      },
      unitTestEvidence: {
        command: "npm.cmd test -- tests/unit/phaseVerification.test.ts",
        exitCode: 0,
        passed: true,
        summary: ["Test Files 1 passed (1)", "Tests 1 passed (1)"],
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
    const checkIds = report.checks.map((check) => check.id);
    const markdown = phase1VerificationMarkdown(report);

    expect(checkIds.join(",")).toBe("source_validation,ingestion_dry_run,local_migration_dry_run,migration_schema_contract,market_persistence_contract,history_persistence_contract,strategy_research_contract,quant_backtest_contract,asset_identity_contract,ingestion_run_audit_contract,source_observability_contract,row_count_audit,latest_snapshot_audit,raw_sample_audit,local_cache_freshness,file_cache_temp_files,local_sync_audit,degraded_source_handling,web_api_surface_contract,refresh_endpoint_protection,idempotent_upsert_test");
    expect(report.scope).toBe("local");
    expect(report.ok).toBe(false);
    expect(report.summary.blocked).toBe(1);
    expect(checkIds).toContain("local_sync_audit");
    expect(checkIds).toContain("local_migration_dry_run");
    expect(checkIds).toContain("file_cache_temp_files");
    expect(checkIds).not.toContain("remote_sync_audit");
    expect(checkIds).not.toContain("remote_migration_dry_run");
    expect(checkIds).not.toContain("cron_readiness");
    expect(checkIds).not.toContain("deployment_evidence_required");
    expect(checkIds).not.toContain("github_actions_scheduler");
    expect(checkIds).not.toContain("production_deployment_smoke");
    expect(report.cron.status).toBe("skipped");
    expect(report.cron.missingRequirements).toEqual([]);
    expect(report.cron.actionItems).toEqual([]);
    expect(report.cron.notes.join(" ")).toContain("skipped for local-only phase verification");
    expect(JSON.stringify(report.cron)).not.toContain("CRON_SECRET or POE2ARB_REFRESH_SECRET");
    expect(JSON.stringify(report.cron)).not.toContain("Set DATABASE_URL in the Vercel production environment.");
    expect(report.notes.join(" ")).toContain("scoped to local/cache and local warehouse checks");
    expect(markdown).toContain("- scope: local");
    expect(markdown).toContain("## File cache temp files");
    expect(markdown).toContain("- summary: No stale file cache temp files were found.");
    expect(markdown).toContain("- data/.*.tmp: none");
    expect(markdown).toContain("## Local sync audit");
    expect(markdown).toContain("Set POT_LOCAL_DATABASE_URL in .env.local for the local research warehouse.");
    expect(markdown).toContain("Run npm run db:local:config after Docker is available to validate docker-compose.local.yml.");
    expect(markdown).toContain("Start local Postgres with npm run db:local:up, then verify it with npm run db:local:ps.");
    expect(markdown).toContain("Run npm run cli -- db preflight --local before any local warehouse write.");
    expect(markdown).toContain("Run npm run cli -- db migrate --dry-run --local to inspect pending local schema changes.");
    expect(markdown).toContain("Run npm run cli -- data audit --local --format markdown to verify local row counts and latest snapshot hash.");
    expect(markdown).toContain("missing tables: none");
    expect(markdown).toContain("warehouse audit notes: POT_LOCAL_DATABASE_URL is not configured, so local warehouse audit cannot run.");
    expect(markdown).not.toContain("## Remote sync audit");
    expect(markdown).not.toContain("## Protected hourly cron readiness");
  });

  it("warns when stale file-cache temp files are present", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const local = auditLocalMarketState(fixtureMarketState);
    const report = buildPhase1VerificationReport({
      scope: "local",
      generatedAt: "2026-06-07T10:30:00.000Z",
      sourceHealth: fixtureMarketState.sourceHealth,
      ingestionDryRun: buildIngestionDryRunSummary(fixtureMarketState),
      migrationDryRuns: {
        remote: migrationDryRun("remote"),
        local: migrationDryRun("local"),
      },
      fileCacheTempFiles: [{
        relativePath: "data/.market-state.json.123.456.tmp",
        bytes: 5,
        modifiedAt: "2026-06-07T10:00:00.000Z",
      }],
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
    const check = report.checks.find((item) => item.id === "file_cache_temp_files");
    const markdown = phase1VerificationMarkdown(report);

    expect(check).toMatchObject({ status: "warning" });
    expect(check?.summary).toBe("1 stale file cache temp file(s) were found.");
    expect(check?.evidence).toContain("data/.market-state.json.123.456.tmp; bytes: 5; modified at: 2026-06-07T10:00:00.000Z");
    expect(check?.actionItems).toContain("After confirming no refresh is running, inspect and remove stale data/.*.tmp files.");
    expect(markdown).toContain("## File cache temp files");
    expect(markdown).toContain("data/.market-state.json.123.456.tmp");
  });

  it("keeps missing unit-test evidence guidance scoped to local verification", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const local = auditLocalMarketState(fixtureMarketState);
    const report = buildPhase1VerificationReport({
      scope: "local",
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
    const check = report.checks.find((item) => item.id === "idempotent_upsert_test");

    expect(check).toMatchObject({ status: "warning" });
    expect(check?.summary).toBe("This local report did not receive unit evidence; run local-only verification to execute the bounded unit suite automatically.");
    expect(check?.actionItems).toContain(
      "Run npm run cli -- phase verify --local-only --refresh-cache --format markdown before checkpointing local Phase 1 changes.",
    );
    expect(check?.summary).not.toContain("--include-unit-tests");
    expect(check?.actionItems.join(" ")).not.toContain("--production-url");
  });

  it("records local Postgres setup readiness evidence when provided", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const local = auditLocalMarketState(fixtureMarketState);
    const report = buildPhase1VerificationReport({
      scope: "local",
      generatedAt: "2026-06-07T10:30:00.000Z",
      sourceHealth: fixtureMarketState.sourceHealth,
      ingestionDryRun: buildIngestionDryRunSummary(fixtureMarketState),
      migrationDryRuns: {
        remote: migrationDryRun("remote"),
        local: migrationDryRun("local"),
      },
      localSetup,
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
    const check = report.checks.find((item) => item.id === "local_postgres_setup");
    const markdown = phase1VerificationMarkdown(report);

    expect(check).toMatchObject({ status: "pass" });
    expect(check?.evidence).toContain("compose service: pot-postgres");
    expect(check?.evidence).toContain("localhost port binding: yes");
    expect(check?.evidence).toContain("npm scripts: up yes, down yes, ps yes, config yes");
    expect(report.localSetup?.composeLocalhostPort).toBe(true);
    expect(markdown).toContain("## Local Postgres setup");
  });

  it("records local runtime readiness evidence separately from setup assets", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const local = auditLocalMarketState(fixtureMarketState);
    const report = buildPhase1VerificationReport({
      scope: "local",
      generatedAt: "2026-06-07T10:30:00.000Z",
      sourceHealth: fixtureMarketState.sourceHealth,
      ingestionDryRun: buildIngestionDryRunSummary(fixtureMarketState),
      migrationDryRuns: {
        remote: migrationDryRun("remote"),
        local: migrationDryRun("local"),
      },
      localRuntime: localRuntimeMissingDocker,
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
    const check = report.checks.find((item) => item.id === "local_runtime_readiness");
    const markdown = phase1VerificationMarkdown(report);

    expect(check).toMatchObject({ status: "warning" });
    expect(check?.summary).toContain("runtime is not ready");
    expect(check?.evidence).toContain("runtime status: missing_docker");
    expect(check?.evidence).toContain("docker CLI available: no");
    expect(check?.evidence).toContain("compose config valid: skipped");
    expect(check?.actionItems).toContain("Install Docker Desktop or put docker on PATH before using the project local Postgres service.");
    expect(check?.actionItems).toContain("Run npm run db:local:config after Docker is available to validate docker-compose.local.yml.");
    expect(check?.actionItems).toContain("Start local Postgres with npm run db:local:up, then verify it with npm run db:local:ps.");
    expect(check?.actionItems).toContain("Use npm run db:local:down to stop the local service after verification.");
    expect(report.localRuntime?.status).toBe("missing_docker");
    expect(markdown).toContain("## Local runtime readiness");
  });

  it("uses production ingestion evidence for cron readiness when production URL evidence is available", () => {
    const originalCronSecret = process.env.CRON_SECRET;
    const originalRefreshSecret = process.env.POE2ARB_REFRESH_SECRET;
    try {
      delete process.env.CRON_SECRET;
      delete process.env.POE2ARB_REFRESH_SECRET;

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
        productionSmoke: {
          generatedAt: "2026-06-07T10:31:00.000Z",
          baseUrl: "https://pot.example.test",
          ok: true,
          endpointOk: true,
          phase1Ready: false,
          endpoints: [],
          ingestion: {
            cacheStatus: "fresh",
            cacheAgeMinutes: 5,
            refreshedAt: fixtureMarketState.refreshedAt,
            marketSnapshots: fixtureMarketState.snapshots.length,
            exchangePairs: fixtureMarketState.exchangeEdges.length,
            rawSamples: fixtureMarketState.rawSamples.length,
            latestStrategies: 20,
            backtestAvailable: true,
            databaseConfigured: false,
            databaseConnected: false,
            migrationsPending: 2,
            cronProtected: true,
            cronProductionReady: false,
            cronMissingRequirements: ["DATABASE_URL"],
            remoteSyncStatus: "not_configured",
            localSyncStatus: "not_configured",
            sourceStatuses: { poe2scout: "ok" },
            actionItems: ["Set DATABASE_URL in the Vercel production environment."],
          },
          phase1Blockers: ["DATABASE_URL"],
          notes: ["production evidence fixture"],
        },
      });

      expect(report.productionSmoke?.baseUrl).toBe("https://pot.example.test");
      expect(report.cron.protected).toBe(true);
      expect(report.cron.missingRequirements).toEqual(["DATABASE_URL"]);
      expect(report.cron.actionItems.join(" ")).not.toContain("CRON_SECRET");
      expect(report.checks.find((check) => check.id === "production_deployment_smoke")).toMatchObject({ status: "blocked" });
      expect(report.checks.find((check) => check.id === "production_deployment_smoke")?.actionItems).toEqual([
        "Set DATABASE_URL in the Vercel production environment.",
      ]);
      expect(report.checks.find((check) => check.id === "cron_readiness")?.evidence).toContain(
        "missing requirements: DATABASE_URL",
      );
      expect(report.notes.join(" ")).toContain("Protected hourly cron readiness is blocked by: DATABASE_URL.");
      expect(report.notes.join(" ")).not.toContain("required environment and plan");
      expect(report.cron.notes.join(" ")).toContain("Vercel cron schedule matches the hourly ingestion target.");
      expect(phase1VerificationMarkdown(report)).toContain("Production deployment smoke");
    } finally {
      if (originalCronSecret === undefined) {
        delete process.env.CRON_SECRET;
      } else {
        process.env.CRON_SECRET = originalCronSecret;
      }
      if (originalRefreshSecret === undefined) {
        delete process.env.POE2ARB_REFRESH_SECRET;
      } else {
        process.env.POE2ARB_REFRESH_SECRET = originalRefreshSecret;
      }
    }
  });

  it("keeps production cron scheduler gaps actionable", () => {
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
      productionSmoke: {
        generatedAt: "2026-06-07T10:31:00.000Z",
        baseUrl: "https://pot.example.test",
        ok: true,
        endpointOk: true,
        phase1Ready: false,
        endpoints: [],
        ingestion: {
          cacheStatus: "fresh",
          cacheAgeMinutes: 5,
          refreshedAt: fixtureMarketState.refreshedAt,
          marketSnapshots: fixtureMarketState.snapshots.length,
          exchangePairs: fixtureMarketState.exchangeEdges.length,
          rawSamples: fixtureMarketState.rawSamples.length,
          latestStrategies: 20,
          backtestAvailable: true,
          databaseConfigured: true,
          databaseConnected: true,
          migrationsPending: 0,
          cronProtected: true,
          cronProductionReady: false,
          cronMissingRequirements: ["hourly production scheduler"],
          remoteSyncStatus: "in_sync",
          localSyncStatus: "in_sync",
          sourceStatuses: { poe2scout: "ok" },
          actionItems: ["Fix production hourly scheduler coverage."],
        },
        phase1Blockers: ["hourly production scheduler"],
        notes: ["production evidence fixture"],
      },
    });

    const cronCheck = report.checks.find((check) => check.id === "cron_readiness");

    expect(cronCheck).toMatchObject({ status: "blocked" });
    expect(report.cron.missingRequirements).toEqual(["hourly production scheduler"]);
    expect(report.cron.actionItems).toContain(
      "Upgrade the Vercel project for hourly Vercel Cron.",
    );
    expect(report.cron.actionItems).not.toContain("No cron readiness action is required.");
    expect(cronCheck?.evidence).toContain("missing requirements: hourly production scheduler");
  });

  it("propagates production cache stale recovery actions into phase verification", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const local = auditLocalMarketState(fixtureMarketState);
    const report = buildPhase1VerificationReport({
      generatedAt: "2026-06-12T12:30:00.000Z",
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
      productionSmoke: {
        generatedAt: "2026-06-12T12:31:00.000Z",
        baseUrl: "https://pot.example.test",
        ok: true,
        endpointOk: true,
        phase1Ready: false,
        endpoints: [],
        ingestion: {
          cacheStatus: "stale",
          cacheAgeMinutes: 134,
          refreshedAt: fixtureMarketState.refreshedAt,
          marketSnapshots: fixtureMarketState.snapshots.length,
          exchangePairs: fixtureMarketState.exchangeEdges.length,
          rawSamples: fixtureMarketState.rawSamples.length,
          latestStrategies: 20,
          backtestAvailable: true,
          databaseConfigured: true,
          databaseConnected: true,
          migrationsPending: 0,
          cronProtected: true,
          cronProductionReady: true,
          cronMissingRequirements: [],
          remoteSyncStatus: "in_sync",
          localSyncStatus: "in_sync",
          sourceStatuses: { poe2scout: "ok" },
          actionItems: [
            "Run npm run cli -- data refresh or verify the protected cron/GitHub Actions refresh path.",
            "For production, trigger the Refresh Market Cache GitHub Actions workflow_dispatch or run npm run cli -- deploy smoke --refresh-cache with a configured refresh secret.",
          ],
        },
        phase1Blockers: ["production cache stale"],
        notes: ["production evidence fixture"],
      },
    });

    const productionCheck = report.checks.find((check) => check.id === "production_deployment_smoke");

    expect(productionCheck).toMatchObject({ status: "blocked" });
    expect(productionCheck?.evidence).toContain("phase 1 blockers: production cache stale");
    expect(productionCheck?.actionItems).toEqual(expect.arrayContaining([
      "For production, trigger the Refresh Market Cache GitHub Actions workflow_dispatch or run npm run cli -- deploy smoke --refresh-cache with a configured refresh secret.",
    ]));
    expect(phase1VerificationMarkdown(report)).toContain("workflow_dispatch");
    expect(phase1VerificationMarkdown(report)).toContain("deploy smoke --refresh-cache");
  });

  it("records GitHub Actions scheduler freshness evidence when provided", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const local = auditLocalMarketState(fixtureMarketState);
    const schedulerAudit = buildGithubActionsSchedulerAudit({
      generatedAt: "2026-06-12T13:12:00.000Z",
      repo: "MyiZzz/POT",
      workflow: "refresh-market-cache.yml",
      targetMaxAgeMinutes: 60,
      runs: parseGithubActionsRuns([
        {
          databaseId: 27410681248,
          status: "completed",
          conclusion: "success",
          event: "schedule",
          createdAt: "2026-06-12T10:41:46Z",
          updatedAt: "2026-06-12T10:42:02Z",
          url: "https://github.com/MyiZzz/POT/actions/runs/27410681248",
          headBranch: "main",
        },
      ]),
    });
    const report = buildPhase1VerificationReport({
      generatedAt: "2026-06-12T13:12:00.000Z",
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
      schedulerAudit,
    });

    const schedulerCheck = report.checks.find((check) => check.id === "github_actions_scheduler");

    expect(report.schedulerAudit?.status).toBe("stale");
    expect(schedulerCheck).toMatchObject({ status: "warning" });
    expect(schedulerCheck?.evidence).toEqual(expect.arrayContaining([
      "repo: MyiZzz/POT",
      "workflow: refresh-market-cache.yml",
      "status: stale",
      "last success age minutes: 149",
      "latest successful run id: 27410681248",
      "latest successful run url: https://github.com/MyiZzz/POT/actions/runs/27410681248",
    ]));
    expect(schedulerCheck?.actionItems).toEqual(expect.arrayContaining([
      "Trigger the Refresh Market Cache GitHub Actions workflow_dispatch run.",
      "Run npm run cli -- deploy smoke --refresh-cache when a local refresh secret is available.",
    ]));
    expect(report.notes.join(" ")).toContain("GitHub Actions scheduler evidence was read for MyiZzz/POT refresh-market-cache.yml.");
    expect(phase1VerificationMarkdown(report)).toContain("## GitHub Actions scheduler");
    expect(phase1VerificationMarkdown(report)).toContain("workflow_dispatch");
  });

  it("blocks GitHub Actions scheduler evidence without a successful run", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const local = auditLocalMarketState(fixtureMarketState);
    const report = buildPhase1VerificationReport({
      generatedAt: "2026-06-12T13:12:00.000Z",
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
      schedulerAudit: buildGithubActionsSchedulerAudit({
        generatedAt: "2026-06-12T13:12:00.000Z",
        repo: "MyiZzz/POT",
        workflow: "refresh-market-cache.yml",
        targetMaxAgeMinutes: 60,
        runs: [],
      }),
    });

    const schedulerCheck = report.checks.find((check) => check.id === "github_actions_scheduler");

    expect(schedulerCheck).toMatchObject({ status: "blocked" });
    expect(schedulerCheck?.evidence).toContain("status: missing");
    expect(schedulerCheck?.evidence).toContain("latest successful run id: none");
    expect(schedulerCheck?.actionItems).toContain("Trigger the Refresh Market Cache GitHub Actions workflow_dispatch run.");
  });

  it("diagnoses missing scheduler secrets without swallowing following log lines", () => {
    const diagnosis = diagnoseGithubActionsFailureLog([
      "missing repository secret(s): CRON_SECRET, REFRESH_URL",
      "Error: refresh failed before request",
      "Cache refresh failed with HTTP 401",
    ].join("\n"));

    expect(diagnosis.category).toBe("missing_refresh_secrets");
    expect(diagnosis.actionItems).toEqual([
      "Set missing GitHub repository secret(s): CRON_SECRET, REFRESH_URL.",
    ]);
    expect(diagnosis.actionItems.join(" ")).not.toContain("Error");
    expect(diagnosis.actionItems.join(" ")).not.toContain("HTTP");

    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const local = auditLocalMarketState(fixtureMarketState);
    const schedulerAudit = buildGithubActionsSchedulerAudit({
      generatedAt: "2026-06-12T13:12:00.000Z",
      repo: "MyiZzz/POT",
      workflow: "refresh-market-cache.yml",
      targetMaxAgeMinutes: 60,
      latestFailureDiagnosis: diagnosis,
      runs: parseGithubActionsRuns([
        {
          databaseId: 27972513422,
          status: "completed",
          conclusion: "failure",
          event: "schedule",
          createdAt: "2026-06-12T13:00:00Z",
          updatedAt: "2026-06-12T13:00:15Z",
          url: "https://github.com/MyiZzz/POT/actions/runs/27972513422",
          headBranch: "main",
        },
      ]),
    });
    const report = buildPhase1VerificationReport({
      generatedAt: "2026-06-12T13:12:00.000Z",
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
      schedulerAudit,
    });
    const schedulerCheck = report.checks.find((check) => check.id === "github_actions_scheduler");
    const markdown = phase1VerificationMarkdown(report);
    const csv = phase1VerificationCsv(report);

    expect(schedulerCheck).toMatchObject({ status: "blocked" });
    expect(schedulerCheck?.evidence).toContain("latest failure category: missing_refresh_secrets");
    expect(schedulerCheck?.actionItems).toContain("Set missing GitHub repository secret(s): CRON_SECRET, REFRESH_URL.");
    expect(markdown).toContain("latest failure category: missing_refresh_secrets");
    expect(markdown).toContain("Set missing GitHub repository secret(s): CRON_SECRET, REFRESH_URL.");
    expect(csv).toContain("latest failure category: missing_refresh_secrets");
    expect(csv).toContain("Set missing GitHub repository secret(s): CRON_SECRET, REFRESH_URL.");
  });

  it("records GitHub Actions scheduler failed-log diagnosis evidence when provided", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const local = auditLocalMarketState(fixtureMarketState);
    const schedulerAudit = buildGithubActionsSchedulerAudit({
      generatedAt: "2026-06-12T13:12:00.000Z",
      repo: "MyiZzz/POT",
      workflow: "refresh-market-cache.yml",
      targetMaxAgeMinutes: 60,
      latestFailureDiagnosis: diagnoseGithubActionsFailureLog([
        "Vercel cache refresh returned HTTP 402. Restore the Vercel project/account live state before rerunning the scheduler.",
        "Cache refresh failed with HTTP 402",
        "Payment required",
        "DEPLOYMENT_DISABLED",
      ].join("\n")),
      runs: parseGithubActionsRuns([
        {
          databaseId: 27972513422,
          status: "completed",
          conclusion: "failure",
          event: "schedule",
          createdAt: "2026-06-12T13:00:00Z",
          updatedAt: "2026-06-12T13:00:15Z",
          url: "https://github.com/MyiZzz/POT/actions/runs/27972513422",
          headBranch: "main",
        },
      ]),
    });
    const report = buildPhase1VerificationReport({
      generatedAt: "2026-06-12T13:12:00.000Z",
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
      schedulerAudit,
    });
    const schedulerCheck = report.checks.find((check) => check.id === "github_actions_scheduler");
    const markdown = phase1VerificationMarkdown(report);
    const csv = phase1VerificationCsv(report);

    expect(schedulerCheck).toMatchObject({ status: "blocked" });
    expect(schedulerCheck?.evidence).toEqual(expect.arrayContaining([
      "latest failure category: vercel_deployment_disabled",
      "latest failure summary: The scheduler reached production, but Vercel returned an account/project availability response.",
      "latest failure evidence 4: DEPLOYMENT_DISABLED",
    ]));
    expect(schedulerCheck?.actionItems).toContain("Restore the Vercel project/account live state before rerunning the scheduler.");
    expect(markdown).toContain("latest failure category: vercel_deployment_disabled");
    expect(csv).toContain("latest failure category: vercel_deployment_disabled");
    expect(csv).toContain("DEPLOYMENT_DISABLED");
  });

  it("records deployment environment audit evidence when provided", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const local = auditLocalMarketState(fixtureMarketState);
    const deploymentEnvAudit = buildDeploymentEnvAudit({
      generatedAt: "2026-06-12T14:30:00.000Z",
      baseUrl: "https://pot.example.test",
      ingestionPayload: {
        database: {
          configured: false,
          connected: false,
          migrationsPending: 2,
        },
        cron: {
          protected: true,
          productionReady: false,
          missingRequirements: ["DATABASE_URL"],
          actionItems: ["Set DATABASE_URL in the Vercel production environment."],
        },
        sync: {
          actionItems: ["Set DATABASE_URL for the remote warehouse."],
        },
        syncTargets: {
          local: {
            actionItems: ["Set POT_LOCAL_DATABASE_URL for the local warehouse."],
          },
        },
      },
      githubRepo: "MyiZzz/POT",
      githubSecrets: requiredGithubSecrets,
      githubVariables: requiredGithubVariables,
      vercelProject: validVercelProject,
      vercelConfig: validVercelConfig,
    });
    const report = buildPhase1VerificationReport({
      generatedAt: "2026-06-12T14:30:00.000Z",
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
      deploymentEnvAudit,
    });

    const envCheck = report.checks.find((check) => check.id === "deployment_env_audit");

    expect(report.deploymentEnvAudit?.blockers).toEqual(["DATABASE_URL"]);
    expect(envCheck).toMatchObject({ status: "blocked" });
    expect(envCheck?.evidence).toEqual(expect.arrayContaining([
      "url: https://pot.example.test",
      "blockers: DATABASE_URL",
      "vercel project linked: yes",
      "vercel project id: prj_example",
      "vercel org id: team_example",
      "vercel project name: pot",
      "vercel project missing requirements: none",
      "vercel cron route: /api/cron/refresh",
      "vercel cron configured: yes",
      "vercel cron schedule: 0 * * * *",
      "vercel cron target schedule: 0 * * * *",
      "vercel cron schedule matches target: yes",
      "vercel cron missing requirements: none",
      "vercel project live: unverified",
      "vercel latest deployment id: unavailable",
      "vercel latest deployment state: unavailable",
      "vercel latest deployment target: unavailable",
      "vercel latest deployment git sha: unavailable",
      "vercel latest deployment git ref: unavailable",
      "vercel latest deployment git sha in sync: unverified",
      "vercel latest deployment missing requirements: none",
      "deployment expected git sha: unverified",
      "deployment observed git sha: unavailable",
      "deployment observed git ref: unavailable",
      "deployment git sha in sync: unverified",
      "deployment missing requirements: none",
      "database configured: no",
      "cron protected: yes",
      "github present secrets: CRON_SECRET, REFRESH_URL, VERCEL_TOKEN",
      "github missing required secrets: none",
      "github required variables: VERCEL_ORG_ID, VERCEL_PROJECT_ID",
      "github present variables: VERCEL_ORG_ID, VERCEL_PROJECT_ID",
      "github missing required variables: none",
      "github missing recommended variables: REQUIRE_POSTGRES_REFRESH",
    ]));
    expect(envCheck?.actionItems).toEqual(expect.arrayContaining([
      "Set DATABASE_URL in the Vercel production environment.",
      "Set GitHub repository variable REQUIRE_POSTGRES_REFRESH=true after DATABASE_URL is configured and migrations are applied.",
    ]));
    expect(report.notes.join(" ")).toContain("Deployment environment evidence was read from https://pot.example.test");
    expect(phase1VerificationMarkdown(report)).toContain("## Deployment environment audit");
    expect(phase1VerificationMarkdown(report)).not.toContain("postgres://");
  });

  it("records Deploy to Vercel workflow failure evidence in deployment environment checks", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const local = auditLocalMarketState(fixtureMarketState);
    const deploymentEnvAudit = buildDeploymentEnvAudit({
      generatedAt: "2026-06-12T14:30:00.000Z",
      baseUrl: "not configured",
      ingestionPayload: null,
      productionErrorMessage: "Production URL is not configured; runtime /api/ingestion was not fetched.",
      githubRepo: "MyiZzz/POT",
      githubSecrets: ["CRON_SECRET", "REFRESH_URL"],
      githubVariables: [],
      githubLatestDeployRun: {
        databaseId: 27981112448,
        workflowName: "Deploy to Vercel",
        status: "completed",
        conclusion: "failure",
        event: "push",
        headSha: "8afa816360eb19a3c86727b5ae50288483a0e7f4",
        headBranch: "main",
        createdAt: "2026-06-22T20:15:40Z",
        updatedAt: "2026-06-22T20:15:51Z",
        url: "https://github.com/MyiZzz/POT/actions/runs/27981112448",
      },
      githubDeployFailureDiagnosis: diagnoseDeploymentGithubWorkflowFailureLog(
        "Vercel deployment failed; missing deployment configuration: VERCEL_TOKEN VERCEL_ORG_ID VERCEL_PROJECT_ID",
      ),
      vercelProject: validVercelProject,
      vercelConfig: validVercelConfig,
    });
    const report = buildPhase1VerificationReport({
      generatedAt: "2026-06-12T14:30:00.000Z",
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
      deploymentEnvAudit,
    });
    const envCheck = report.checks.find((check) => check.id === "deployment_env_audit");
    const csv = phase1VerificationCsv(report);

    expect(envCheck).toMatchObject({ status: "blocked" });
    expect(envCheck?.evidence).toEqual(expect.arrayContaining([
      "github deploy workflow latest run id: 27981112448",
      "github deploy workflow latest run status: completed/failure",
      "github deploy workflow latest run head sha: 8afa816360eb19a3c86727b5ae50288483a0e7f4",
      "github deploy workflow failure category: missing_vercel_deploy_configuration",
    ]));
    expect(envCheck?.actionItems).toContain("Set missing GitHub deployment configuration: VERCEL_TOKEN, VERCEL_ORG_ID, VERCEL_PROJECT_ID.");
    expect(csv).toContain("github deploy workflow failure category: missing_vercel_deploy_configuration");
  });

  it("propagates stale production deployment git evidence into phase verification", () => {
    const expectedSha = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    const observedSha = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const local = auditLocalMarketState(fixtureMarketState);
    const deploymentEnvAudit = buildDeploymentEnvAudit({
      generatedAt: "2026-06-12T14:30:00.000Z",
      baseUrl: "https://pot.example.test",
      ingestionPayload: {
        database: {
          configured: true,
          connected: true,
          migrationsPending: 0,
        },
        cron: {
          protected: true,
          productionReady: true,
          missingRequirements: [],
          actionItems: [],
        },
        deployment: {
          provider: "vercel",
          environment: "production",
          url: "pot.example.test",
          commitSha: observedSha,
          commitRef: "main",
        },
      },
      githubRepo: "MyiZzz/POT",
      githubSecrets: requiredGithubSecrets,
      githubVariables: readyGithubVariables,
      vercelProject: validVercelProject,
      vercelConfig: validVercelConfig,
      expectedGitSha: expectedSha,
    });
    const report = buildPhase1VerificationReport({
      generatedAt: "2026-06-12T14:30:00.000Z",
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
      deploymentEnvAudit,
    });

    const envCheck = report.checks.find((check) => check.id === "deployment_env_audit");

    expect(report.deploymentEnvAudit?.blockers).toEqual(["production deployment git sha"]);
    expect(envCheck).toMatchObject({ status: "blocked" });
    expect(envCheck?.evidence).toEqual(expect.arrayContaining([
      `blockers: production deployment git sha`,
      `deployment expected git sha: ${expectedSha}`,
      `deployment observed git sha: ${observedSha}`,
      "deployment observed git ref: main",
      "deployment git sha in sync: no",
      "deployment missing requirements: production deployment git sha",
    ]));
    expect(envCheck?.actionItems).toContain(
      `Redeploy the current main commit ${expectedSha} to Vercel; latest production reports ${observedSha}.`,
    );
  });

  it("propagates Vercel control-plane deployment blockers into phase verification", () => {
    const expectedSha = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    const observedSha = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const local = auditLocalMarketState(fixtureMarketState);
    const deploymentEnvAudit = buildDeploymentEnvAudit({
      generatedAt: "2026-06-12T14:30:00.000Z",
      baseUrl: "https://pot.example.test",
      ingestionPayload: {
        database: {
          configured: true,
          connected: true,
          migrationsPending: 0,
        },
        cron: {
          protected: true,
          productionReady: true,
          missingRequirements: [],
          actionItems: [],
        },
        deployment: {
          provider: "vercel",
          environment: "production",
          url: "pot.example.test",
          commitSha: expectedSha,
          commitRef: "main",
        },
      },
      githubRepo: "MyiZzz/POT",
      githubSecrets: requiredGithubSecrets,
      githubVariables: readyGithubVariables,
      vercelProject: validVercelProject,
      vercelConfig: validVercelConfig,
      vercelDeploymentEvidence: {
        project: {
          live: false,
          latestDeployment: {
            id: "dpl_old",
          },
        },
        deployments: {
          deployments: [
            {
              id: "dpl_old",
              state: "READY",
              target: "production",
              meta: {
                githubCommitSha: observedSha,
                githubCommitRef: "main",
              },
            },
          ],
        },
      },
      expectedGitSha: expectedSha,
    });
    const report = buildPhase1VerificationReport({
      generatedAt: "2026-06-12T14:30:00.000Z",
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
      deploymentEnvAudit,
    });

    const envCheck = report.checks.find((check) => check.id === "deployment_env_audit");

    expect(report.deploymentEnvAudit?.blockers).toEqual([
      "Vercel project live state",
      "Vercel latest deployment git sha",
    ]);
    expect(envCheck).toMatchObject({ status: "blocked" });
    expect(envCheck?.evidence).toEqual(expect.arrayContaining([
      "vercel project live: no",
      "vercel latest deployment id: dpl_old",
      "vercel latest deployment state: READY",
      "vercel latest deployment target: production",
      `vercel latest deployment git sha: ${observedSha}`,
      "vercel latest deployment git ref: main",
      "vercel latest deployment git sha in sync: no",
      "vercel latest deployment missing requirements: Vercel project live state, Vercel latest deployment git sha",
    ]));
    expect(envCheck?.actionItems).toContain(
      "Restore the Vercel project live state so pushed main commits can create and serve production deployments.",
    );
  });

  it("records failed production smoke endpoints in verification evidence", () => {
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
      productionSmoke: {
        generatedAt: "2026-06-07T10:31:00.000Z",
        baseUrl: "https://pot.example.test",
        ok: false,
        endpointOk: false,
        phase1Ready: false,
        endpoints: [
          {
            id: "quant_backtest_csv",
            method: "GET",
            path: "/api/quant/backtest?format=csv&top=20&maxWindows=4",
            expectedStatus: 200,
            status: null,
            ok: false,
            durationMs: 20_000,
            errorMessage: "fetch failed",
          },
        ],
        ingestion: null,
        phase1Blockers: ["production ingestion status unavailable"],
        notes: ["production evidence fixture"],
      },
    });

    const productionCheck = report.checks.find((check) => check.id === "production_deployment_smoke");

    expect(productionCheck).toMatchObject({ status: "blocked" });
    expect(productionCheck?.evidence).toContain("failed endpoint count: 1");
    expect(productionCheck?.evidence.join("\n")).toContain("/api/quant/backtest?format=csv&top=20&maxWindows=4");
    expect(productionCheck?.evidence.join("\n")).toContain("error: fetch failed");
  });

  it("records when phase verification refreshes the active cache before audit", () => {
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
        testFiles: PHASE1_UNIT_TEST_FILES,
        coverageNotes: PHASE1_UNIT_COVERAGE_NOTES,
      },
      cacheRefresh: {
        refreshedAt: fixtureMarketState.refreshedAt,
        marketSnapshots: fixtureMarketState.snapshots.length,
        exchangePairs: fixtureMarketState.exchangeEdges.length,
        rawSamples: fixtureMarketState.rawSamples.length,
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

    const check = report.checks.find((item) => item.id === "active_cache_refresh");
    expect(check).toMatchObject({ status: "pass" });
    expect(check?.evidence).toContain(`refreshed at: ${fixtureMarketState.refreshedAt}`);
    expect(check?.evidence).toContain("Postgres written: no");
    expect(report.cacheRefresh?.marketSnapshots).toBe(fixtureMarketState.snapshots.length);
    expect(report.notes.join(" ")).toContain("refreshed active cache storage");
    expect(report.notes.join(" ")).not.toContain("This report is read-only");
  });

  it("blocks active cache refresh evidence when refreshed cache has no market rows", () => {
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
      cacheRefresh: {
        refreshedAt: fixtureMarketState.refreshedAt,
        marketSnapshots: 0,
        exchangePairs: 0,
        rawSamples: 0,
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

    const check = report.checks.find((item) => item.id === "active_cache_refresh");
    expect(check).toMatchObject({ status: "blocked" });
    expect(check?.evidence).toContain("market snapshots: 0");
    expect(check?.evidence).toContain("exchange pairs: 0");
    expect(check?.evidence).toContain("raw samples: 0");
    expect(check?.actionItems.join(" ")).toContain("phase verify");
  });

  it("blocks active cache refresh evidence when refreshed cache is stale", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const local = auditLocalMarketState(fixtureMarketState);
    const report = buildPhase1VerificationReport({
      generatedAt: "2026-06-07T12:30:00.000Z",
      sourceHealth: fixtureMarketState.sourceHealth,
      ingestionDryRun: buildIngestionDryRunSummary(fixtureMarketState),
      migrationDryRuns: {
        remote: migrationDryRun("remote"),
        local: migrationDryRun("local"),
      },
      cacheRefresh: {
        refreshedAt: "2026-06-07T10:30:00.000Z",
        marketSnapshots: fixtureMarketState.snapshots.length,
        exchangePairs: fixtureMarketState.exchangeEdges.length,
        rawSamples: fixtureMarketState.rawSamples.length,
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

    const check = report.checks.find((item) => item.id === "active_cache_refresh");
    expect(check).toMatchObject({ status: "blocked" });
    expect(check?.evidence).toContain("status: stale");
    expect(check?.evidence).toContain("age minutes: 120");
    expect(check?.evidence).toContain("target max age minutes: 60");
    expect(check?.actionItems.join(" ")).toContain("rebuild the local market cache");
  });

  it("records bounded history backfill preview evidence", () => {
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
      backfillPreview: {
        from: "2026-06-06T00:00:00.000Z",
        to: "2026-06-07T00:00:00.000Z",
        maxHours: 25,
        sourceStateRefreshedAt: fixtureMarketState.refreshedAt,
        candidateHistoryPoints: 12,
        hours: 2,
        totalSnapshots: 12,
        postgresWritten: false,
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

    const check = report.checks.find((item) => item.id === "backfill_preview");
    expect(check).toMatchObject({ status: "pass" });
    expect(check?.evidence).toContain("candidate history points: 12");
    expect(check?.evidence).toContain("backfill hours: 2");
    expect(check?.evidence).toContain("reconstructed market snapshots: 12");
    expect(check?.evidence).toContain("Postgres written: no");
    expect(report.backfillPreview?.maxHours).toBe(25);
    expect(phase1VerificationMarkdown(report)).toContain("## Backfill preview");
  });

  it("blocks when bounded history backfill preview has no historical snapshots", () => {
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
      backfillPreview: {
        from: "2026-06-06T00:00:00.000Z",
        to: "2026-06-07T00:00:00.000Z",
        maxHours: 25,
        candidateHistoryPoints: 0,
        hours: 0,
        totalSnapshots: 0,
        postgresWritten: false,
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

    const check = report.checks.find((item) => item.id === "backfill_preview");
    expect(check).toMatchObject({ status: "blocked" });
    expect(check?.evidence).toContain("candidate history points: 0");
    expect(check?.actionItems.join(" ")).toContain("data backfill");
  });

  it("blocks when bounded history backfill preview lacks source refresh evidence", () => {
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
      backfillPreview: {
        from: "2026-06-06T00:00:00.000Z",
        to: "2026-06-07T00:00:00.000Z",
        maxHours: 25,
        candidateHistoryPoints: 12,
        hours: 2,
        totalSnapshots: 12,
        postgresWritten: false,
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

    const check = report.checks.find((item) => item.id === "backfill_preview");
    expect(check).toMatchObject({ status: "blocked" });
    expect(check?.evidence).toContain("source state refreshed at: unavailable");
    expect(check?.actionItems.join(" ")).toContain("data backfill");
  });

  it("records broad POE2Scout market scope coverage evidence", () => {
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
      marketScope: {
        requiredCategories: ["currency", "essences", "runes"],
        presentRequiredCategories: ["currency", "essences", "runes"],
        missingRequiredCategories: [],
        businessAreas: [
          { area: "currency categories", categoryIds: ["currency"], presentCategoryIds: ["currency"], count: 8 },
          { area: "exchange pairs", categoryIds: [], presentCategoryIds: [], count: 10 },
          { area: "crafting currencies", categoryIds: ["currency", "essences", "runes"], presentCategoryIds: ["currency", "essences", "runes"], count: 17 },
        ],
        totalCategories: 3,
        categoryCounts: [
          { category: "currency", count: 8 },
          { category: "runes", count: 5 },
          { category: "essences", count: 4 },
        ],
        marketSnapshots: 17,
        exchangePairs: 10,
        itemHistoryRows: 20,
        dailyMarketStats: 20,
        rawSamples: 5,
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

    const check = report.checks.find((item) => item.id === "market_scope_coverage");
    expect(check).toMatchObject({ status: "pass" });
    expect(check?.evidence).toContain("missing required categories: none");
    expect(check?.evidence).toContain("business areas covered: 3/3");
    expect(check?.evidence).toContain("missing business areas: none");
    expect(check?.evidence).toContain("business area crafting currencies: yes (currency, essences, runes; rows: 17)");
    expect(check?.evidence).toContain("total categories observed: 3");
    expect(check?.evidence).toContain("observed categories: currency, essences, runes");
    expect(check?.evidence).toContain("exchange pairs: 10");
    expect(report.marketScope?.presentRequiredCategories).toEqual(["currency", "essences", "runes"]);
    expect(phase1VerificationMarkdown(report)).toContain("## Market scope coverage");
  });

  it("blocks when required market scope categories are missing but broad market evidence exists", () => {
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
      marketScope: {
        requiredCategories: ["currency", "essences", "runes"],
        presentRequiredCategories: ["currency"],
        missingRequiredCategories: ["essences", "runes"],
        totalCategories: 1,
        categoryCounts: [{ category: "currency", count: 8 }],
        marketSnapshots: 8,
        exchangePairs: 10,
        itemHistoryRows: 20,
        dailyMarketStats: 20,
        rawSamples: 5,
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

    const check = report.checks.find((item) => item.id === "market_scope_coverage");
    expect(check).toMatchObject({ status: "blocked" });
    expect(check?.evidence).toContain("missing required categories: essences, runes");
    expect(check?.evidence).toContain("observed categories: currency");
    expect(check?.actionItems).toContain("Inspect missing POE2Scout categories: essences, runes.");
    expect(check?.actionItems).toContain("Run npm run cli -- data refresh --dry-run --format json and inspect marketScope.missingRequiredCategories plus source notes.");
    expect(check?.actionItems).toContain("Run npm run cli -- sources validate --format markdown to confirm POE2Scout category discovery is not degraded.");
    expect(check?.actionItems).toContain("If POE2Scout has retired or renamed a category, update the fallback category list with fixture evidence before treating it as covered.");
  });

  it("blocks when market scope present categories do not cover required categories", () => {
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
      marketScope: {
        requiredCategories: ["currency", "essences", "runes"],
        presentRequiredCategories: ["currency"],
        missingRequiredCategories: [],
        totalCategories: 1,
        categoryCounts: [{ category: "currency", count: 8 }],
        marketSnapshots: 8,
        exchangePairs: 10,
        itemHistoryRows: 20,
        dailyMarketStats: 20,
        rawSamples: 5,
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

    const check = report.checks.find((item) => item.id === "market_scope_coverage");

    expect(check).toMatchObject({ status: "blocked" });
    expect(check?.evidence).toContain("missing required categories: essences, runes");
    expect(check?.actionItems).toContain("Inspect missing POE2Scout categories: essences, runes.");
  });

  it("blocks when goal-level market business areas are not covered", () => {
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
      marketScope: {
        requiredCategories: ["currency"],
        presentRequiredCategories: ["currency"],
        missingRequiredCategories: [],
        businessAreas: [
          { area: "currency categories", categoryIds: ["currency"], presentCategoryIds: ["currency"], count: 8 },
          { area: "catalysts", categoryIds: ["breach"], presentCategoryIds: [], count: 0 },
          { area: "item history endpoints", categoryIds: [], presentCategoryIds: [], count: 20 },
        ],
        totalCategories: 1,
        categoryCounts: [{ category: "currency", count: 8 }],
        marketSnapshots: 8,
        exchangePairs: 10,
        itemHistoryRows: 20,
        dailyMarketStats: 20,
        rawSamples: 5,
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

    const check = report.checks.find((item) => item.id === "market_scope_coverage");
    expect(check).toMatchObject({ status: "blocked" });
    expect(check?.evidence).toContain("business areas covered: 2/3");
    expect(check?.evidence).toContain("missing business areas: catalysts");
    expect(check?.evidence).toContain("business area catalysts: no (none; rows: 0)");
    expect(check?.actionItems).toContain("Inspect missing market business areas: catalysts.");
    expect(check?.actionItems).toContain("Review buildPhaseMarketScopeEvidence category mappings before treating Phase 1 full-market ingestion as complete.");
  });

  it("blocks when market scope lacks core exchange or history evidence", () => {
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
      marketScope: {
        requiredCategories: ["currency"],
        presentRequiredCategories: ["currency"],
        missingRequiredCategories: [],
        totalCategories: 1,
        categoryCounts: [{ category: "currency", count: 8 }],
        marketSnapshots: 8,
        exchangePairs: 0,
        itemHistoryRows: 0,
        dailyMarketStats: 0,
        rawSamples: 0,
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

    const check = report.checks.find((item) => item.id === "market_scope_coverage");
    expect(check).toMatchObject({ status: "blocked" });
    expect(check?.evidence).toContain("exchange pairs: 0");
    expect(check?.actionItems.join(" ")).toContain("data refresh --dry-run");
  });

  it("records asset metadata coverage evidence", () => {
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
      assetCoverage: {
        totalAssetRows: 10,
        uniqueCanonicalAssetIds: 10,
        sourceIds: ["poe2scout", "poe_ninja"],
        sourceAssetIdRows: 10,
        displayNameRows: 10,
        normalizedNameRows: 10,
        categoryRows: 10,
        subcategoryRows: 8,
        iconUrlRows: 10,
        metadataRows: 10,
        firstSeenRows: 10,
        lastSeenRows: 10,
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

    const check = report.checks.find((item) => item.id === "asset_metadata_coverage");
    expect(check).toMatchObject({ status: "pass" });
    expect(check?.evidence).toContain("asset rows: 10");
    expect(check?.evidence).toContain("source ids: poe2scout, poe_ninja");
    expect(check?.evidence).toContain("icon urls: 10/10 (100%)");
    expect(check?.evidence).toContain("metadata rows: 10/10");
    expect(report.assetCoverage?.uniqueCanonicalAssetIds).toBe(10);
    expect(phase1VerificationMarkdown(report)).toContain("## Asset metadata coverage");
  });

  it("blocks asset metadata coverage when POE2Scout asset rows are missing", () => {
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
      assetCoverage: {
        totalAssetRows: 10,
        uniqueCanonicalAssetIds: 10,
        sourceIds: ["poe_ninja"],
        sourceAssetIdRows: 10,
        displayNameRows: 10,
        normalizedNameRows: 10,
        categoryRows: 10,
        subcategoryRows: 10,
        iconUrlRows: 10,
        metadataRows: 10,
        firstSeenRows: 10,
        lastSeenRows: 10,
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

    const check = report.checks.find((item) => item.id === "asset_metadata_coverage");
    expect(check).toMatchObject({ status: "blocked" });
    expect(check?.evidence).toContain("source ids: poe_ninja");
    expect(check?.actionItems.join(" ")).toContain("Restore POE2Scout asset rows");
  });

  it("records secondary source comparison evidence when poe.ninja overlaps the primary source", () => {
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
      sourceComparison: {
        primarySourceId: "poe2scout",
        secondarySourceId: "poe_ninja",
        primarySnapshots: 100,
        secondarySnapshots: 12,
        overlappingAssets: 8,
        sourceComparisonGroups: 8,
        secondaryCategories: ["currency", "vaal"],
        secondaryHealthStatus: "ok",
        notes: [],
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

    const check = report.checks.find((item) => item.id === "secondary_source_comparison");
    expect(check).toMatchObject({ status: "pass" });
    expect(check?.evidence).toContain("secondary health: ok");
    expect(check?.evidence).toContain("overlapping assets: 8");
    expect(check?.evidence).toContain("secondary categories: currency, vaal");
    expect(report.sourceComparison?.secondarySnapshots).toBe(12);
    expect(phase1VerificationMarkdown(report)).toContain("## Secondary source comparison");
  });

  it("blocks secondary source comparison when source roles are swapped", () => {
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
      sourceComparison: {
        primarySourceId: "poe_ninja",
        secondarySourceId: "poe2scout",
        primarySnapshots: 12,
        secondarySnapshots: 100,
        overlappingAssets: 8,
        sourceComparisonGroups: 8,
        secondaryCategories: ["currency", "vaal"],
        secondaryHealthStatus: "ok",
        notes: [],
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

    const check = report.checks.find((item) => item.id === "secondary_source_comparison");

    expect(check).toMatchObject({ status: "blocked" });
    expect(check?.evidence).toContain("primary source: poe_ninja");
    expect(check?.evidence).toContain("secondary source: poe2scout");
    expect(check?.actionItems).toContain("Restore POE2Scout primary ingestion before relying on secondary comparison evidence.");
  });

  it("warns when secondary source comparison is degraded without blocking primary ingestion", () => {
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
      sourceComparison: {
        primarySourceId: "poe2scout",
        secondarySourceId: "poe_ninja",
        primarySnapshots: 100,
        secondarySnapshots: 0,
        overlappingAssets: 0,
        sourceComparisonGroups: 0,
        secondaryCategories: [],
        secondaryHealthStatus: "degraded",
        notes: ["poe.ninja unavailable"],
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

    const check = report.checks.find((item) => item.id === "secondary_source_comparison");
    expect(check).toMatchObject({ status: "warning" });
    expect(check?.evidence).toContain("secondary health: degraded");
    expect(check?.evidence).toContain("notes: poe.ninja unavailable");
    expect(check?.actionItems).toContain("Keep poe.ninja degraded-safe; do not block POE2Scout ingestion on secondary source instability.");
  });

  it("warns when secondary source has overlapping rows but health is degraded", () => {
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
      sourceComparison: {
        primarySourceId: "poe2scout",
        secondarySourceId: "poe_ninja",
        primarySnapshots: 100,
        secondarySnapshots: 12,
        overlappingAssets: 8,
        sourceComparisonGroups: 8,
        secondaryCategories: ["currency", "vaal"],
        secondaryHealthStatus: "degraded",
        notes: ["poe.ninja health check failed after rows were captured"],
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

    const check = report.checks.find((item) => item.id === "secondary_source_comparison");
    expect(check).toMatchObject({ status: "warning" });
    expect(check?.evidence).toContain("secondary health: degraded");
    expect(check?.evidence).toContain("overlapping assets: 8");
    expect(check?.evidence).toContain("notes: poe.ninja health check failed after rows were captured");
  });

  it("warns when asset identity is complete but rich metadata coverage is low", () => {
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
      assetCoverage: {
        totalAssetRows: 10,
        uniqueCanonicalAssetIds: 10,
        sourceIds: ["poe2scout"],
        sourceAssetIdRows: 10,
        displayNameRows: 10,
        normalizedNameRows: 10,
        categoryRows: 10,
        subcategoryRows: 4,
        iconUrlRows: 8,
        metadataRows: 10,
        firstSeenRows: 10,
        lastSeenRows: 10,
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

    const check = report.checks.find((item) => item.id === "asset_metadata_coverage");
    expect(check).toMatchObject({ status: "warning" });
    expect(check?.evidence).toContain("icon urls: 8/10 (80%)");
    expect(check?.evidence).toContain("subcategories: 4/10 (40%)");
    expect(check?.actionItems.join(" ")).toContain("fallback metadata");
  });

  it("blocks when asset identity or metadata coverage is incomplete", () => {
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
      assetCoverage: {
        totalAssetRows: 10,
        uniqueCanonicalAssetIds: 9,
        sourceIds: ["poe2scout"],
        sourceAssetIdRows: 10,
        displayNameRows: 10,
        normalizedNameRows: 9,
        categoryRows: 10,
        subcategoryRows: 8,
        iconUrlRows: 10,
        metadataRows: 9,
        firstSeenRows: 10,
        lastSeenRows: 10,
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

    const check = report.checks.find((item) => item.id === "asset_metadata_coverage");
    expect(check).toMatchObject({ status: "blocked" });
    expect(check?.evidence).toContain("unique canonical asset ids: 9");
    expect(check?.evidence).toContain("metadata rows: 9/10");
    expect(check?.actionItems.join(" ")).toContain("asset row normalization");
  });

  it("blocks when migration dry-run SQL no longer creates the required warehouse schema", () => {
    const remoteDatabase = databaseStatus("remote");
    const localDatabase = databaseStatus("local");
    const local = auditLocalMarketState(fixtureMarketState);
    const brokenSql = "CREATE TABLE IF NOT EXISTS assets (canonical_asset_id text PRIMARY KEY);";
    const brokenMigration = {
      ...migrationDryRun("remote"),
      migrations: [
        {
          id: "0001_broken",
          title: "Broken warehouse schema",
          sqlSha256: migrationSqlSha256(brokenSql),
          statementCount: migrationStatementCount(brokenSql),
          sql: brokenSql,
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
    const marketPersistenceCheck = report.checks.find((item) => item.id === "market_persistence_contract");
    const historyPersistenceCheck = report.checks.find((item) => item.id === "history_persistence_contract");
    const strategyResearchCheck = report.checks.find((item) => item.id === "strategy_research_contract");
    const quantBacktestCheck = report.checks.find((item) => item.id === "quant_backtest_contract");
    const assetIdentityCheck = report.checks.find((item) => item.id === "asset_identity_contract");
    const ingestionRunCheck = report.checks.find((item) => item.id === "ingestion_run_audit_contract");
    const observabilityCheck = report.checks.find((item) => item.id === "source_observability_contract");
    expect(check).toMatchObject({ status: "blocked" });
    expect(check?.evidence.join(" ")).toContain("market_snapshots_hourly");
    expect(check?.evidence).toContain("hourly snapshot unique key: no");
    expect(check?.actionItems).toContain("Update src/lib/db/schema.ts so migrations create every required Phase 1 warehouse table.");
    expect(marketPersistenceCheck).toMatchObject({ status: "blocked" });
    expect(marketPersistenceCheck?.evidence).toContain("market_snapshots_hourly table: no");
    expect(marketPersistenceCheck?.evidence).toContain("exchange_pairs_hourly table: no");
    expect(marketPersistenceCheck?.evidence.join(" ")).toContain("price_ex numeric");
    expect(marketPersistenceCheck?.evidence).toContain("snapshot pricing fields: no");
    expect(marketPersistenceCheck?.evidence).toContain("hourly idempotency keys: no");
    expect(marketPersistenceCheck?.actionItems).toContain("Update market_snapshots_hourly and exchange_pairs_hourly migration coverage before treating Phase 1 market persistence as ready.");
    expect(historyPersistenceCheck).toMatchObject({ status: "blocked" });
    expect(historyPersistenceCheck?.evidence).toContain("item_history_hourly table: no");
    expect(historyPersistenceCheck?.evidence).toContain("daily_market_stats table: no");
    expect(historyPersistenceCheck?.evidence.join(" ")).toContain("price_ex numeric");
    expect(historyPersistenceCheck?.evidence).toContain("daily OHLC fields: no");
    expect(historyPersistenceCheck?.evidence).toContain("history idempotency keys: no");
    expect(historyPersistenceCheck?.actionItems).toContain("Update item_history_hourly and daily_market_stats migration coverage before treating Phase 1 historical persistence as ready.");
    expect(strategyResearchCheck).toMatchObject({ status: "blocked" });
    expect(strategyResearchCheck?.evidence).toContain("strategy_runs table: no");
    expect(strategyResearchCheck?.evidence).toContain("strategies table: no");
    expect(strategyResearchCheck?.evidence).toContain("strategy_edges table: no");
    expect(strategyResearchCheck?.evidence).toContain("strategy_playbooks table: no");
    expect(strategyResearchCheck?.evidence.join(" ")).toContain("strategy_type text NOT NULL");
    expect(strategyResearchCheck?.evidence).toContain("strategy run membership migration: no");
    expect(strategyResearchCheck?.actionItems).toContain("Update strategy_runs, strategies, strategy_edges, and strategy_playbooks migration coverage before treating strategy persistence as ready.");
    expect(quantBacktestCheck).toMatchObject({ status: "blocked" });
    expect(quantBacktestCheck?.evidence).toContain("quant_signal_runs table: no");
    expect(quantBacktestCheck?.evidence).toContain("quant_signals table: no");
    expect(quantBacktestCheck?.evidence).toContain("backtest_runs table: no");
    expect(quantBacktestCheck?.evidence).toContain("backtest_trades table: no");
    expect(quantBacktestCheck?.evidence.join(" ")).toContain("label text NOT NULL");
    expect(quantBacktestCheck?.evidence).toContain("backtest trade idempotency key: no");
    expect(quantBacktestCheck?.actionItems).toContain("Update quant_signal_runs, quant_signals, backtest_runs, and backtest_trades migration coverage before treating quant or backtest persistence as ready.");
    expect(assetIdentityCheck).toMatchObject({ status: "blocked" });
    expect(assetIdentityCheck?.evidence).toContain("assets table: yes");
    expect(assetIdentityCheck?.evidence).toContain("asset_aliases table: no");
    expect(assetIdentityCheck?.evidence.join(" ")).toContain("display_name text NOT NULL");
    expect(assetIdentityCheck?.evidence).toContain("metadata/source id fields: no");
    expect(assetIdentityCheck?.actionItems).toContain("Update asset and asset_aliases migration coverage before treating Phase 1 asset persistence as ready.");
    expect(ingestionRunCheck).toMatchObject({ status: "blocked" });
    expect(ingestionRunCheck?.evidence).toContain("ingestion_runs table: no");
    expect(ingestionRunCheck?.evidence.join(" ")).toContain("run_id text PRIMARY KEY");
    expect(ingestionRunCheck?.evidence).toContain("row count fields: no");
    expect(ingestionRunCheck?.actionItems).toContain("Update ingestion_runs migration coverage before treating persisted ingestion audits as Phase 1 ready.");
    expect(observabilityCheck).toMatchObject({ status: "blocked" });
    expect(observabilityCheck?.evidence).toContain("source_health table: no");
    expect(observabilityCheck?.evidence).toContain("raw_samples table: no");
    expect(observabilityCheck?.evidence.join(" ")).toContain("sample_hash text PRIMARY KEY");
    expect(observabilityCheck?.evidence).toContain("source degradation fields: no");
    expect(observabilityCheck?.actionItems).toContain("Update source_health and raw_samples migration coverage before treating source observability as Phase 1 ready.");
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
        testFiles: PHASE1_UNIT_TEST_FILES,
        coverageNotes: PHASE1_UNIT_COVERAGE_NOTES,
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
    expect(check).toMatchObject({ label: "Bounded Phase 1 unit suite" });
    expect(check?.evidence.join(" ")).toContain("Test Files 2 passed");
    expect(check?.evidence.join(" ")).toContain("test files: tests/unit/sources.test.ts");
    expect(check?.evidence.join(" ")).toContain("coverage: tests/unit/db.test.ts covers migration dry-runs, migration execution transactions");
    expect(check?.evidence.join(" ")).toContain("coverage: tests/unit/syncPull.test.ts covers sync pull comparison, merge preservation, write safety");
    expect(report.summary.warning).toBe(0);
  });

  it("passes checkpoint document coverage when every phase tag has a document", () => {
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
      checkpointDocs: {
        tags: ["phase-1-alpha", "phase-1-alpha-local"],
        docs: ["phase-1-alpha"],
        missingDocs: [],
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
    const check = report.checks.find((item) => item.id === "checkpoint_docs_coverage");

    expect(check).toMatchObject({ status: "pass" });
    expect(check?.summary).toBe("Every phase tag has a matching checkpoint document.");
    expect(check?.evidence).toContain("covered phase tags: 2/2");
    expect(check?.evidence).toContain("checkpoint docs total: 1");
    expect(check?.evidence).toContain("missing docs: none");
  });

  it("blocks checkpoint document coverage when a phase tag has no document", () => {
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
      checkpointDocs: {
        tags: ["phase-1-alpha", "phase-1-missing"],
        docs: ["phase-1-alpha"],
        missingDocs: ["phase-1-missing"],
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
    const check = report.checks.find((item) => item.id === "checkpoint_docs_coverage");

    expect(check).toMatchObject({ status: "blocked" });
    expect(check?.evidence).toContain("covered phase tags: 1/2");
    expect(check?.evidence).toContain("missing docs: docs/checkpoints/phase-1-missing.md");
    expect(check?.actionItems).toContain("Add docs/checkpoints/phase-1-missing.md before checkpointing or pushing the tag.");
  });

  it("warns when checkpoint document coverage cannot read phase tags", () => {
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
      checkpointDocs: {
        tags: [],
        docs: ["phase-1-alpha"],
        missingDocs: [],
        errorMessage: "git tag --list failed",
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
    const check = report.checks.find((item) => item.id === "checkpoint_docs_coverage");

    expect(check).toMatchObject({ status: "warning" });
    expect(check?.evidence).toContain("checkpoint docs total: 1");
    expect(check?.evidence).toContain("error: git tag --list failed");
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
