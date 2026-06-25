import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PHASE1_UNIT_COVERAGE_NOTES, PHASE1_UNIT_TEST_FILES } from "@/lib/ingestion/phase1UnitSuite";

describe("Phase 1 verifier unit suite", () => {
  it("covers production deployment, scheduler, warehouse, and sync guardrails", () => {
    expect(PHASE1_UNIT_TEST_FILES).toEqual(expect.arrayContaining([
      "tests/unit/db.test.ts",
      "tests/unit/refreshRoutes.test.ts",
      "tests/unit/ingestionApi.test.ts",
      "tests/unit/sourcesApi.test.ts",
      "tests/unit/marketApi.test.ts",
      "tests/unit/backtestApi.test.ts",
      "tests/unit/syncPull.test.ts",
      "tests/unit/deploymentEnvAudit.test.ts",
      "tests/unit/vercelConfig.test.ts",
      "tests/unit/productionSmoke.test.ts",
      "tests/unit/githubActionsScheduler.test.ts",
      "tests/unit/ingestionStatus.test.ts",
      "tests/unit/sourceReports.test.ts",
      "tests/unit/ingestionStatusInputs.test.ts",
      "tests/unit/fileStore.test.ts",
      "tests/unit/phase1UnitSuite.test.ts",
      "tests/unit/phaseVerification.test.ts",
      "tests/unit/strategyFilters.test.ts",
    ]));
  });

  it("keeps sync pull write-safety evidence visible in the verifier handoff", () => {
    expect(PHASE1_UNIT_COVERAGE_NOTES).toContain(
      "tests/unit/syncPull.test.ts covers sync pull comparison, merge preservation, write safety, forced replacement, and credential-safe errors.",
    );
  });

  it("references existing unit test files", () => {
    expect(PHASE1_UNIT_TEST_FILES.filter((file) => !existsSync(file))).toEqual([]);
  });

  it("keeps a handoff note for every listed unit test file", () => {
    const notedFiles = new Set(PHASE1_UNIT_COVERAGE_NOTES.map((note) => note.split(" covers ", 1)[0]));

    expect([...notedFiles].sort()).toEqual([...PHASE1_UNIT_TEST_FILES].sort());
  });

  it("keeps cron refresh route evidence visible in the verifier handoff", () => {
    expect(PHASE1_UNIT_COVERAGE_NOTES).toContain(
      "tests/unit/refreshRoutes.test.ts covers cron refresh authorization, credential-safe failures, and persistence mode wiring.",
    );
  });

  it("keeps API behavior evidence visible in the verifier handoff", () => {
    expect(PHASE1_UNIT_COVERAGE_NOTES).toEqual(expect.arrayContaining([
      "tests/unit/ingestionApi.test.ts covers ingestion status API JSON, Markdown, CSV, and source-health evidence.",
      "tests/unit/sourcesApi.test.ts covers cached and live source health API exports.",
      "tests/unit/marketApi.test.ts covers market asset, asset detail, and asset history API exports.",
      "tests/unit/backtestApi.test.ts covers persisted backtest API skipped-state and export formats.",
    ]));
  });

  it("keeps deployment and ingestion ops evidence visible in the verifier handoff", () => {
    expect(PHASE1_UNIT_COVERAGE_NOTES).toEqual(expect.arrayContaining([
      "tests/unit/deploymentEnvAudit.test.ts covers deployment environment blocker classification and credential-safe evidence.",
      "tests/unit/vercelConfig.test.ts covers Vercel Cron, GitHub fallback scheduling, and deploy workflow guardrails.",
      "tests/unit/productionSmoke.test.ts covers production smoke checks, refresh probes, retries, and safe failure summaries.",
      "tests/unit/githubActionsScheduler.test.ts covers hourly refresh scheduler evidence and deployment-disabled diagnosis.",
      "tests/unit/ingestionStatus.test.ts covers ingestion status Markdown, CSV, and cache status reporting.",
      "tests/unit/sourceReports.test.ts covers source health Markdown action items and table escaping.",
      "tests/unit/ingestionStatusInputs.test.ts covers ingestion status input reuse and storage fallback behavior.",
      "tests/unit/fileStore.test.ts covers blob read timeout bounds, atomic local cache writes, and stale cache temp-file auditing.",
      "tests/unit/phaseVerification.test.ts covers Phase 1 verification gates, Markdown/CSV reports, and credential redaction.",
    ]));
  });

  it("keeps scanner filter evidence visible in the verifier handoff", () => {
    expect(PHASE1_UNIT_COVERAGE_NOTES).toContain(
      "tests/unit/strategyFilters.test.ts covers scanner query parsing, bounded filters, source facets, freshness windows, and combined scanner filters.",
    );
  });

  it("keeps the suite self-check visible in the verifier handoff", () => {
    expect(PHASE1_UNIT_COVERAGE_NOTES).toContain(
      "tests/unit/phase1UnitSuite.test.ts covers the bounded Phase 1 unit file list and handoff coverage notes.",
    );
  });
});
