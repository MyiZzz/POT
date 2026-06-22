# Checkpoint: Phase 1 Database Migration CSV CLI

- checkpoint name: phase-1-db-migrate-csv-cli
- phase: Phase 1 - Data Foundation And Local/Remote Sync
- created at: 2026-06-22T11:50:00+08:00
- implementation commit: same checkpoint commit
- git tag: phase-1-db-migrate-csv-cli

## Objective

Make the Phase 1 migration review gate easier to capture as spreadsheet-safe evidence by adding CSV output for `npm run cli -- db migrate`, especially dry-run migration plans.

## Completed Work

- Added `db migrate --dry-run --format csv` output for target, env var, configuration state, migration count, migration IDs, titles, SQL SHA-256 fingerprints, and statement counts.
- Added CSV output for migration apply results so `--format csv` remains consistent when migrations are actually applied after preflight.
- Reused the existing CSV redaction and research-only manual boundary used by database status, database preflight, and data audit handoffs.
- Updated CLI usage and format guidance to list database migrations as CSV-capable.
- Documented migration dry-run CSV usage in deployment persistence guidance.
- Added CLI unit coverage proving dry-run CSV includes fingerprints and statement counts without dumping SQL bodies.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`
- `docs/deployment.md`
- `docs/checkpoints/phase-1-db-migrate-csv-cli.md`

## Database Migrations

- None.
- No Postgres writes were performed.
- Docker/Compose was not started.

## Commands Run

```powershell
npm.cmd --silent run cli -- db migrate --dry-run --local --format csv
npm.cmd test -- --run tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --include-unit-tests --format json
```

## Verification Result

- `db migrate --dry-run --local --format csv` exited 0 and emitted CSV rows instead of Markdown.
- Focused CLI test suite passed: 1 file, 54 tests.
- Typecheck passed.
- Lint passed with zero warnings.
- Full unit suite passed: 33 files, 389 tests.
- Production build passed.
- Local Phase 1 verifier exited 0 and reported `pass=25`, `warning=1`, `blocked=1`.
- The remaining verifier warning is local Docker/Compose availability.
- The remaining verifier block is local warehouse sync because `POT_LOCAL_DATABASE_URL` is not configured.

## CSV Surface Result

`npm run cli -- db migrate --dry-run --local --format csv` now emits rows grouped by:

- `migration_dry_run`
- `migration`
- `migration_metric`

Each row includes:

- target and section,
- metric name and value,
- migration status where applicable,
- SQL fingerprint and statement count evidence,
- manual research boundary.

## Deployment Status

- Commit push triggers the GitHub Actions `Deploy to Vercel` workflow.
- The latest deployment workflow currently fails before deployment because repository secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` are missing.
- Vercel project `pot` remains `live=false` until deployment credentials or local CLI connectivity are restored.

## Known Risks

- This checkpoint is an operational evidence export improvement only; it does not configure `DATABASE_URL` or `POT_LOCAL_DATABASE_URL`.
- Dry-run CSV intentionally omits SQL bodies; Markdown/JSON remain available when SQL text review is needed.
- Successful production deployment still requires the missing Vercel repository secrets or a working authenticated Vercel CLI path.

## Next Checkpoint

- Continue Phase 1 migration and warehouse evidence improvements, or restore Vercel deployment credentials so pushed commits can produce current production deployments.
