# Checkpoint: phase-1-migration-dry-run

## Phase

Phase 1: Postgres data foundation.

## Objective

Allow the Postgres warehouse migration plan to be reviewed before any cloud or local database connection is available, reducing first-run migration risk once credentials are configured.

## Completed Work

- Added `npm run cli -- db migrate --dry-run`.
- Supported dry-run output for both remote and local targets.
- Dry-run output includes target, env var, configured status, masked URL, no-connection flags, migration metadata, and SQL text.
- The dry run does not connect to Postgres and does not execute migrations.
- Updated README Quick Start and cloud/local Postgres workflow examples.
- Added unit coverage for local target dry-run output and expected schema SQL.

## Changed Files

- `README.md`
- `src/cli/index.ts`
- `src/lib/db/migrations.ts`
- `tests/unit/db.test.ts`

## Database Migrations

None. This checkpoint only exposes the existing migration plan for review.

## Commands Run

```bash
npm.cmd test -- tests/unit/db.test.ts
npm.cmd run typecheck
npm.cmd run cli -- db migrate --dry-run --local --format json
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run cli -- sources validate --format json
npm.cmd run cli -- data audit --remote --format json
npm.cmd run cli -- data audit --local --format json
npm.cmd run cli -- data refresh --dry-run --format json
git diff --check
```

Also ran a changed-diff sensitive-word scan. No actual credential values were found.

## Verification Result

- `npm.cmd test -- tests/unit/db.test.ts`: passed, 20 tests.
- `npm.cmd run typecheck`: passed with `next typegen && tsc --noEmit`.
- `db migrate --dry-run --local --format json`: passed with `dryRun=true`, target `local`, env var `POT_LOCAL_DATABASE_URL`, `connectionRequired=false`, one migration, and SQL containing `CREATE TABLE IF NOT EXISTS assets`.
- `npm.cmd run lint`: passed.
- `npm.cmd test`: passed, 8 files and 53 tests.
- `npm.cmd run build`: passed and generated all current app/API routes.
- `sources validate --format json`: passed. POE2Scout and poe2db returned ok; poe.ninja remained degraded with HTTP 400 validation errors; reference-only sources remained degraded/disabled as expected.
- `data audit --remote --format json`: passed and reported `DATABASE_URL` is not configured.
- `data audit --local --format json`: passed and reported `POT_LOCAL_DATABASE_URL` is not configured.
- `data refresh --dry-run --format json`: passed and returned no-write ingestion counts from live sources.
- `git diff --check`: passed.

## Strategy Test Result

Not strategy-specific. Existing strategy and benchmark tests passed as part of the full suite.

## UI / Browser Verification

No UI change. `npm.cmd run build` passed and production deployment should verify API health after Vercel deploy.

## Known Risks

- Cloud Postgres remains unverified because `DATABASE_URL` is not configured.
- Local Postgres remains unverified because `POT_LOCAL_DATABASE_URL` is not configured.
- Dry-run cannot know which migrations are already applied because it intentionally does not connect.

## Next Checkpoint

Configure a real Postgres target, run `db migrate`, then verify `data refresh --persist-postgres`, repeated ingestion idempotency, `data audit`, and `sync pull`.

## Commit Hash

Implementation commit: `630763cccb3e3a6e799964107bb37a8e806c36e4`

## Git Tag

`phase-1-migration-dry-run`
