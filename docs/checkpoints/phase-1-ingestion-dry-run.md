# Checkpoint: phase-1-ingestion-dry-run

## Phase

Phase 1: Postgres data foundation.

## Objective

Add a no-write ingestion dry run so source refresh, normalization, row-count audit, and degraded-source handling can be verified before modifying local cache files or Postgres.

## Completed Work

- Added `npm run cli -- data refresh --dry-run`.
- Added a reusable ingestion dry-run summary helper.
- The dry run fetches and normalizes live source data, then reports local audit counts, source status, snapshot hours, and notes.
- The dry run returns `localCacheWritten: false` and `postgresWritten: false`.
- The dry-run CLI branch returns before `saveMarketState` or Postgres persistence can run.
- Updated README Quick Start and CLI command reference.
- Added unit coverage for dry-run summary shape and row counts.

## Changed Files

- `README.md`
- `src/cli/index.ts`
- `src/lib/ingestion/dryRun.ts`
- `tests/unit/refresh.test.ts`

## Database Migrations

None.

## Commands Run

```bash
npm.cmd test -- tests/unit/refresh.test.ts
npm.cmd run cli -- data refresh --dry-run --format json
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run cli -- sources validate --format json
npm.cmd run cli -- data audit --remote --format json
npm.cmd run cli -- db status --format json
git diff --check
```

Also compared `data/market-state.json` `LastWriteTimeUtc` before and after the dry-run command and ran a changed-diff sensitive-word scan. No actual credential values were found.

## Verification Result

- `npm.cmd test -- tests/unit/refresh.test.ts`: passed, 5 tests.
- `npm.cmd run cli -- data refresh --dry-run --format json`: passed and returned `dryRun=true`, `localCacheWritten=false`, `postgresWritten=false`, 385 market snapshots, and 14 raw samples.
- `data/market-state.json` write time remained unchanged before and after the dry run.
- `npm.cmd run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm.cmd run lint`: passed.
- `npm.cmd test`: passed, 8 files and 51 tests.
- `npm.cmd run build`: passed and generated all current app/API routes.
- `sources validate --format json`: passed. POE2Scout and poe2db returned ok; poe.ninja remained degraded with HTTP 400 validation errors; reference-only sources remained degraded/disabled as expected.
- `data audit --remote --format json`: passed and reported `remoteComparison.status = not_configured`.
- `db status --format json`: passed and reported `DATABASE_URL` is not configured.
- `git diff --check`: passed.

## Strategy Test Result

Not strategy-specific. Existing strategy and benchmark tests passed as part of the full suite.

## UI / Browser Verification

No UI change. `npm.cmd run build` passed and production deployment should verify API health after Vercel deploy.

## Known Risks

- Cloud Postgres remains unverified because `DATABASE_URL` is not configured.
- The dry run still performs live source fetches, so public source rate limits and current source degradation can affect its output.
- It proves that the CLI dry-run path does not write local cache files or Postgres, but live Postgres write behavior still requires configured credentials.

## Next Checkpoint

Continue Phase 1 by adding stronger local Postgres setup/status guidance or live Neon verification once `DATABASE_URL` is available.

## Commit Hash

Implementation commit: `1a22fe4c68b27961451a3b2989d6b0508f2a40c7`

## Git Tag

`phase-1-ingestion-dry-run`
