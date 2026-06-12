# Checkpoint: phase-1-deployment-env-audit-cli

## Phase

Phase 1: production ingestion readiness and deployment environment verification.

## Objective

Add a read-only deployment environment audit that proves which production runtime and GitHub Actions configuration gaps still block Phase 1 without exposing secret values.

## Completed Work

- Added `deploy env` CLI support for production environment audits.
- Read production runtime database and cron status from `/api/ingestion`.
- Read GitHub Actions secret and variable names through GitHub CLI JSON output.
- Reported required GitHub scheduler secrets and the recommended `REQUIRE_POSTGRES_REFRESH` variable.
- Added Markdown and JSON output for environment blockers and action items.
- Added retry controls for production `/api/ingestion` reads during env audit.
- Documented the deployment environment audit command.

## Changed Files

- `docs/checkpoints/phase-1-deployment-env-audit-cli.md`
- `docs/deployment.md`
- `src/cli/index.ts`
- `src/lib/ingestion/deploymentEnvAudit.ts`
- `tests/unit/cli.test.ts`
- `tests/unit/deploymentEnvAudit.test.ts`

## Database Migrations

None.

This checkpoint only adds read-only deployment environment diagnostics.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/deploymentEnvAudit.test.ts tests/unit/cli.test.ts
npm.cmd --silent run cli -- deploy env --url https://pot-puce-seven.vercel.app --repo MyiZzz/POT --proxy http://127.0.0.1:7890 --retry-count 5 --retry-delay-ms 1000 --format markdown
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
```

## Verification Result

- Targeted deployment env audit and CLI tests passed: 2 files, 7 tests.
- Live deployment env audit ran successfully and reported blocker `DATABASE_URL`.
- Live deployment env audit confirmed GitHub scheduler secrets `CRON_SECRET` and `REFRESH_URL` are present by name.
- Live deployment env audit reported recommended variable `REQUIRE_POSTGRES_REFRESH` is not set yet.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 21 files, 210 tests.
- Production build passed and generated the expected app/API route graph.

## Data Verification

- Deployment env audit should report production `DATABASE_URL` missing without printing database URLs.
- Deployment env audit should tolerate transient `/api/ingestion` fetch failures through retry options.
- Deployment env audit should report GitHub scheduler secrets by name only.
- Deployment env audit should report missing `REQUIRE_POSTGRES_REFRESH` as a recommended variable until the warehouse is configured.
- CLI usage should list `deploy env`.
- No secret values should be printed.

## Strategy Test Result

Not a strategy-ranking change. Existing strategy tests must pass as part of the full suite.

## UI / Browser Verification

No browser UI changed. Build verification is still required before deployment.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- The audit cannot configure missing credentials; `DATABASE_URL` still requires an external Postgres/Neon connection string.
- GitHub CLI authentication is required to read repository secret and variable names.
- Phase 1 remains blocked until `DATABASE_URL`, remote warehouse sync, and local warehouse sync are configured and verified.

## Next Checkpoint

Configure the cloud Postgres `DATABASE_URL`, run migrations, and use `deploy env` plus Phase verifier to prove the production warehouse is connected.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-deployment-env-audit-cli-prod`
