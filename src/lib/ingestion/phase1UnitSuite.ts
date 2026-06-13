export const PHASE1_UNIT_TEST_FILES = [
  "tests/unit/sources.test.ts",
  "tests/unit/refresh.test.ts",
  "tests/unit/db.test.ts",
  "tests/unit/strategies.test.ts",
  "tests/unit/phaseVerification.test.ts",
  "tests/unit/syncPull.test.ts",
  "tests/unit/deploymentEnvAudit.test.ts",
  "tests/unit/productionSmoke.test.ts",
  "tests/unit/githubActionsScheduler.test.ts",
  "tests/unit/ingestionStatus.test.ts",
  "tests/unit/cli.test.ts",
];

export const PHASE1_UNIT_COVERAGE_NOTES = [
  "tests/unit/sources.test.ts covers POE2Scout and poe.ninja response-shape drift with fixtures.",
  "tests/unit/refresh.test.ts covers refresh persistence, cache writes, and source degradation behavior.",
  "tests/unit/db.test.ts covers migration dry-runs, migration execution transactions, idempotent upserts, raw sample conflicts, warehouse audits, and sync pull merge behavior.",
  "tests/unit/strategies.test.ts covers route math, fees, wear, liquidity filters, playbooks, benchmark evidence, and no-lookahead backtests.",
  "tests/unit/cli.test.ts covers credential-safe local/remote CLI reports and Phase 1 local preflight output.",
];
