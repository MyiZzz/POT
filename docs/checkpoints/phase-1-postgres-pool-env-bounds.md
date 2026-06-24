# Phase 1 Postgres Pool Env Bounds

Date: 2026-06-25
Phase: Phase 1
Git tag: `phase-1-postgres-pool-env-bounds`
Code commit: `3a4ed788236380c21089d9966527ade8b40407ec`

## Objective

Keep cloud/local Postgres ingestion paths from opening an unsafe connection pool size when `POT_PG_POOL_MAX` is missing, invalid, fractional, zero, or excessive.

## Completed Work

- Added `postgresPoolMax` for the shared Postgres client.
- Preserved the existing default pool max of `3`.
- Clamped valid pool max values to `1..10`.
- Kept invalid and zero values on the default fallback.
- Switched `getPool` to use the bounded parser.
- Added unit coverage for default, explicit, fractional, zero, invalid, and oversized values.
- Used parallel read-only agents to confirm this was the smallest useful Phase 1 cut and to re-check Vercel blockers.

## Changed Files

- `src/lib/db/client.ts`
- `tests/unit/db.test.ts`

## Database Migrations

- None

## Commands Run

- `npm.cmd test -- tests/unit/db.test.ts -t "bounds the Postgres pool size environment override"`
- `npm.cmd test -- tests/unit/db.test.ts`
- `npm.cmd test`
- `npm.cmd run lint`
- `npm.cmd run typecheck`
- `npm.cmd run build`
- `git diff --check`
- Changed-diff sensitive value scan for the changed files.
- `gh run list --limit 8`
- `gh run view 28132130123 --log-failed`
- `gh secret list`
- `gh variable list`

## Verification Result

- Focused Postgres pool bounds test passed: 1 test.
- Focused database test file passed: 46 tests.
- Full test suite passed: 35 files, 439 tests.
- Lint passed.
- Typecheck passed.
- Production build passed.
- `git diff --check` passed.
- Changed-diff sensitive value scan found no real secrets.
- Latest Vercel GitHub Actions deployment still did not start because `VERCEL_TOKEN` is missing from repository secrets.
- Refresh Market Cache still fails with Vercel HTTP 402 `DEPLOYMENT_DISABLED`.

## Strategy Test Result

- Not a strategy math change.
- This protects the Phase 1 Postgres client used by ingestion, sync pull, persistence, reports, and database-backed API reads.

## UI/Browser Verification

- Browser verification not run; this is a database client boundary change covered by unit tests and production build.

## Known Risks

- The `10` connection cap is intentionally conservative for Neon/Vercel-style serverless usage. Raise it only with measured production concurrency evidence.
- Production deployment remains blocked by missing GitHub secret `VERCEL_TOKEN`; Vercel deployment will not start until that external secret exists.
- Vercel project metadata still reports `live: false`; the latest production deployment is older than this checkpoint.
- The refresh workflow remains blocked by Vercel HTTP 402 `DEPLOYMENT_DISABLED`, which is external project/account state.

## Next Checkpoint

- Continue Phase 1 production/degraded-path hardening while Vercel account and GitHub secret blockers remain external, or resume deployment recovery after `VERCEL_TOKEN` and Vercel project live state are fixed.
