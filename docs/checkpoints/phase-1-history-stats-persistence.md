# Checkpoint: phase-1-history-stats-persistence

## Phase

Phase 1: Postgres data foundation and full market ingestion.

## Objective

Persist cached source history into the existing `item_history_hourly` and `daily_market_stats` warehouse tables, then expose those counts through audit and ingestion status surfaces.

## Completed Work

- Added item-history row normalization from cached asset history points.
- Added daily market stat row normalization with open, high, low, close, and volume.
- Upserts `item_history_hourly` and `daily_market_stats` inside `persistMarketStateWithClient()`.
- Includes item history and daily stat row counts in persist results, refresh persistence summaries, `db status`, `data audit`, `sync status`, and `/api/ingestion`.
- Updated `/sources` warehouse and local-cache panels with history and daily-stat counts/deltas.
- Updated README and architecture documentation.
- Added unit coverage for item history rows, daily stat rows, audit counts, and persistence SQL.

## Changed Files

- `README.md`
- `docs/architecture.md`
- `src/app/sources/page.tsx`
- `src/cli/index.ts`
- `src/lib/db/audit.ts`
- `src/lib/db/marketRows.ts`
- `src/lib/db/migrations.ts`
- `src/lib/db/postgresStore.ts`
- `src/lib/refresh/marketCache.ts`
- `tests/unit/dashboard.test.ts`
- `tests/unit/db.test.ts`

## Database Migrations

None.

This checkpoint uses the existing Phase 1 `item_history_hourly` and `daily_market_stats` tables from `0001_postgres_foundation`.

## Commands Run

```bash
npm.cmd test -- tests/unit/db.test.ts
npm.cmd run cli -- data audit --remote --format json
npm.cmd run cli -- data backfill --from 2026-06-08 --to 2026-06-08 --source poe2scout --persist-postgres --format json
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run cli -- db status --format json
npm.cmd run cli -- sync status --format json
npm.cmd run cli -- sources validate --format json
npm.cmd run cli -- scan --dry-run --top 8 --format json
git diff --check
```

Also ran a changed-file sensitive-word scan including untracked files. No credential values were found.

## Verification Result

- `npm.cmd test -- tests/unit/db.test.ts`: passed, 16 tests.
- `data audit --remote --format json`: passed and reported local `itemHistory = 2679`, `dailyMarketStats = 2679`, and `remoteComparison.status = not_configured`.
- `data backfill --from 2026-06-08 --to 2026-06-08 --source poe2scout --persist-postgres --format json`: passed with `persistResult.skipped=true` because `DATABASE_URL` is absent.
- `npm.cmd run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm.cmd run lint`: passed.
- `npm.cmd test`: passed, 8 files and 45 tests.
- `npm.cmd run build`: passed and generated all current app/API routes.
- `db status --format json`: passed and reported `DATABASE_URL` unconfigured.
- `sync status --format json`: passed and included `itemHistory` and `dailyMarketStats` in local audit and row-delta output.
- `sources validate --format json`: passed; POE2Scout and poe2db returned ok, poe.ninja remained degraded with HTTP 400 validation errors, reference-only sources remained degraded/disabled as expected.
- `scan --dry-run --top 8 --format json`: passed and returned 8 strategy candidates.
- `git diff --check`: passed with CRLF conversion warnings only.

## Strategy Test Result

Existing strategy tests passed as part of the full suite. Strategy CLI smoke checks passed after the warehouse count changes.

## UI / Browser Verification

`npm.cmd run build` passed for `/sources` and `/api/ingestion` with the new history and daily-stat rows in the status model. Production smoke verification should confirm the deployed status API and sources page remain healthy.

## Known Risks

- Cloud Postgres remains unverified because `DATABASE_URL` is not configured.
- `item_history_hourly` and `daily_market_stats` writes were verified through row builders and fake `Queryable` SQL tests, not a live warehouse.
- Source history points without timezone suffix are treated as UTC before hourly/day grouping.
- Daily stat volume is the summed source history quantity, not executed-trade volume.

## Next Checkpoint

Once Cloud Postgres credentials are configured, run migrations and `data refresh --persist-postgres`, verify live `item_history_hourly` and `daily_market_stats` row counts through `db status` / `data audit --remote`, then test `sync pull --from remote --write` against the populated warehouse.

## Commit Hash

Implementation commit: `57220385a1535d589e3639352f75eca1ede141fb`

## Git Tag

`phase-1-history-stats-persistence`
