import { describe, expect, it } from "vitest";
import { PHASE1_UNIT_TEST_FILES } from "@/lib/ingestion/phase1UnitSuite";

describe("Phase 1 verifier unit suite", () => {
  it("covers production deployment, scheduler, warehouse, and sync guardrails", () => {
    expect(PHASE1_UNIT_TEST_FILES).toEqual(expect.arrayContaining([
      "tests/unit/db.test.ts",
      "tests/unit/syncPull.test.ts",
      "tests/unit/deploymentEnvAudit.test.ts",
      "tests/unit/productionSmoke.test.ts",
      "tests/unit/githubActionsScheduler.test.ts",
      "tests/unit/ingestionStatus.test.ts",
      "tests/unit/phaseVerification.test.ts",
    ]));
  });
});
