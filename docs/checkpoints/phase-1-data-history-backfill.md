# Checkpoint: phase-1-data-history-backfill

## Phase

Phase 1: Postgres data foundation and full market ingestion.

## Objective

Add a `data backfill` CLI path so POT can reconstruct historical asset snapshot windows from cached POE2Scout history points and later upsert those rows into the Postgres warehouse.

## Completed Work

- Added `buildHistoryBackfillFromState()` for validated time-window backfill from cached asset history.
- Reconstructs per-hour `MarketState` objects containing historical asset snapshots for `market_snapshots_hourly`.
- Keeps backfill preview read-only by default.
- Added `data backfill --from ISO --to ISO --source poe2scout --format markdown|json`.
- Added `--persist-postgres` support that upserts reconstructed states with mode `backfill` when `DATABASE_URL` is configured.
- Preserved safe no-credential behavior: `--persist-postgres` returns `persistResult.skipped=true` when `DATABASE_URL` is absent.
- Updated README and architecture docs.
- Added unit coverage for backfill reconstruction and invalid window rejection.

## Changed Files

- `README.md`
- `docs/architecture.md`
- `src/cli/index.ts`
- `src/lib/db/historyBackfill.ts`
- `src/lib/db/index.ts`
- `tests/unit/db.test.ts`

## Database Migrations

None.

This checkpoint writes through the existing `market_snapshots_hourly` table when Postgres is configured. It does not add tables and does not reconstruct historical exchange pair rows.

## Commands Run

```bash
npm.cmd test -- tests/unit/db.test.ts
npm.cmd run cli -- data backfill --from 2026-06-02 --to 2026-06-08 --source poe2scout --format json
npm.cmd run cli -- data backfill --from 2026-06-08 --to 2026-06-08 --source poe2scout --persist-postgres --format json
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run cli -- data audit --remote --format json
npm.cmd run cli -- sources validate --format json
npm.cmd run cli -- sync pull --from remote --format json
npm.cmd run cli -- scan --dry-run --top 8 --format json
npm.cmd run cli -- benchmark strategies --top 80 --format json
git diff --check
```

Also ran a changed-file sensitive-word scan. It matched existing masked database URL test placeholders only; no actual credential values were found.

## Verification Result

- `npm.cmd test -- tests/unit/db.test.ts`: passed, 15 tests.
- `data backfill --from 2026-06-02 --to 2026-06-08 --source poe2scout --format json`: passed and reconstructed 7 historical windows with 2,679 asset snapshots from cached POE2Scout history.
- `data backfill --from 2026-06-08 --to 2026-06-08 --source poe2scout --persist-postgres --format json`: passed with `persistResult.skipped=true` because `DATABASE_URL` is absent.
- `npm.cmd run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm.cmd run lint`: passed.
- `npm.cmd test`: passed, 8 files and 44 tests.
- `npm.cmd run build`: passed and generated all current app/API routes.
- `data audit --remote --format json`: passed and reported `remoteComparison.status = not_configured` because `DATABASE_URL` is absent.
- `sources validate --format json`: passed; POE2Scout and poe2db returned ok, poe.ninja remained degraded with HTTP 400 validation errors, reference-only sources remained degraded/disabled as expected.
- `sync pull --from remote --format json`: passed as safe no-credential fallback with `ok=false`, `wrote=false`, and `DATABASE_URL is not configured.`
- `scan --dry-run --top 8 --format json`: passed and returned 8 strategy candidates.
- `benchmark strategies --top 80 --format json`: passed and kept baseline and experimental families separated.
- `git diff --check`: passed with CRLF conversion warnings only.

## Strategy Test Result

Existing strategy and benchmark tests passed as part of the full suite. Strategy CLI smoke checks passed after the backfill changes.

## UI / Browser Verification

`npm.cmd run build` passed for all current pages and API routes. This checkpoint changes CLI and DB library behavior only; production smoke verification should confirm the deployed app remains healthy after deployment.

## Known Risks

- Cloud Postgres remains unverified because `DATABASE_URL` is not configured.
- `data backfill --persist-postgres` was verified only through safe skipped behavior, not a live warehouse write.
- Backfill reconstructs asset snapshots from cached source history; it does not reconstruct historical exchange pairs.
- Source history points are treated as UTC when no timezone suffix is present.

## Next Checkpoint

Once Cloud Postgres credentials are configured, run migrations, execute `data backfill --persist-postgres` against the live warehouse, verify row counts through `data audit --remote`, and then test `sync pull --from remote --write` against the backfilled rows.

## Commit Hash

Implementation commit: `bffbe13a6bb3011c7823fb493af91fed68b6dfc9`

## Git Tag

`phase-1-data-history-backfill`
