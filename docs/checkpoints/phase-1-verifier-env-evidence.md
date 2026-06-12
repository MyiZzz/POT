# Checkpoint: phase-1-verifier-env-evidence

## Phase

Phase 1: production ingestion readiness and deployment environment verification.

## Objective

Make Phase 1 verification optionally include deployment environment audit evidence so production runtime, GitHub scheduler configuration, and warehouse blockers are visible in one report.

## Completed Work

- Added optional deployment environment audit evidence to `Phase1VerificationReport`.
- Added a `Deployment environment audit` check to Phase verifier.
- Added `--include-env` to `npm run cli -- phase verify`.
- Reused `deploy env` evidence so the verifier reports `DATABASE_URL`, GitHub scheduler secrets, and recommended variables without exposing secret values.
- Kept the environment audit conditional on a production URL so local verification does not read GitHub configuration when no deployment target is being audited.
- Updated deployment documentation to recommend `--include-env` for production Phase 1 verification.

## Changed Files

- `docs/checkpoints/phase-1-verifier-env-evidence.md`
- `docs/deployment.md`
- `src/cli/index.ts`
- `src/lib/ingestion/phase1Verification.ts`
- `tests/unit/cli.test.ts`
- `tests/unit/phaseVerification.test.ts`

## Database Migrations

None.

This checkpoint only changes read-only verification reporting.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/phaseVerification.test.ts tests/unit/deploymentEnvAudit.test.ts tests/unit/cli.test.ts
npm.cmd --silent run cli -- phase verify --include-unit-tests --include-scheduler --include-env --production-url https://pot-puce-seven.vercel.app --repo MyiZzz/POT --proxy http://127.0.0.1:7890 --concurrency 1 --retry-count 5 --retry-delay-ms 1000 --format markdown
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
```

## Verification Result

- Targeted Phase verifier, env audit, and CLI tests passed: 3 files, 25 tests.
- Live Phase verifier with `--include-env` ran successfully and reported deployment env blocker `DATABASE_URL`.
- Live Phase verifier reported GitHub required secrets `CRON_SECRET` and `REFRESH_URL` are present by name.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 21 files, 211 tests.
- Production build passed and generated the expected app/API route graph.

## Data Verification

- Phase verifier should omit deployment environment checks unless `--include-env` is used.
- Phase verifier should record production `DATABASE_URL` configuration status without printing database URLs.
- Phase verifier should record GitHub scheduler secret names and missing recommended variables.
- Phase verifier should only run the deployment environment audit when `--include-env` is paired with a production URL.
- CLI usage should document `--include-env`.
- No secret values should be printed.

## Strategy Test Result

Not a strategy-ranking change. Existing strategy tests must pass as part of the full suite.

## UI / Browser Verification

No browser UI changed. Build verification is still required before deployment.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- The verifier cannot configure missing credentials; `DATABASE_URL` still requires an external Postgres/Neon connection string.
- GitHub CLI authentication is required to read repository secret and variable names.
- Phase 1 remains blocked until `DATABASE_URL`, remote warehouse sync, and local warehouse sync are configured and verified.

## Next Checkpoint

Configure production `DATABASE_URL`, run migrations, then rerun `phase verify --include-env --include-scheduler` to prove the warehouse is connected.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-verifier-env-evidence-prod`
