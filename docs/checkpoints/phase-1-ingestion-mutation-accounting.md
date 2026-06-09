# Checkpoint: phase-1-ingestion-mutation-accounting

## Phase

Phase 1: Postgres data foundation.

## Objective

Make market warehouse ingestion audit output more trustworthy by recording actual insert, update, and skipped row counts for idempotent Postgres upserts.

## Completed Work

- Added mutation accounting to market warehouse persistence.
- Added `RETURNING` clauses to market upserts so inserts and conflict updates are distinguishable.
- Counted `raw_samples` duplicates as skipped because that table uses `ON CONFLICT DO NOTHING`.
- Stored actual inserted and updated counts in `ingestion_runs.rows_inserted` and `ingestion_runs.rows_updated`.
- Exposed `rowsInserted`, `rowsUpdated`, and `rowsSkipped` from the persistence result.
- Surfaced those row mutation counts in CLI refresh/backfill output and cron refresh persistence payloads.
- Added a stateful fixture warehouse test that persists the same market state twice and verifies first-run inserts, second-run updates, and skipped raw samples.

## Changed Files

- `src/lib/db/postgresStore.ts`
- `src/lib/refresh/marketCache.ts`
- `src/cli/index.ts`
- `tests/unit/db.test.ts`

## Database Migrations

None. The existing `ingestion_runs.rows_inserted` and `ingestion_runs.rows_updated` columns are reused with more accurate values.

## Commands Run

```bash
npm.cmd test -- tests/unit/db.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run cli -- sources validate --format json
npm.cmd run cli -- data audit --remote --format json
npm.cmd run cli -- db status --format json
git diff --check
```

Also ran a changed-diff sensitive-word scan. No actual credential values were found.

## Verification Result

- `npm.cmd test -- tests/unit/db.test.ts`: passed, 18 tests.
- `npm.cmd run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm.cmd run lint`: passed.
- `npm.cmd test`: passed, 8 files and 50 tests.
- `npm.cmd run build`: passed and generated all current app/API routes.
- `sources validate --format json`: passed. POE2Scout and poe2db returned ok; poe.ninja remained degraded with HTTP 400 validation errors; reference-only sources remained degraded/disabled as expected.
- `data audit --remote --format json`: passed and reported `remoteComparison.status = not_configured`.
- `db status --format json`: passed and reported `DATABASE_URL` is not configured.
- `git diff --check`: passed.

## Strategy Test Result

Not strategy-specific. Existing strategy tests passed as part of the full suite.

## UI / Browser Verification

No UI change. `npm.cmd run build` passed and production deployment should verify API health after Vercel deploy.

## Known Risks

- Cloud Postgres remains unverified because `DATABASE_URL` is not configured.
- Actual insert/update counts depend on Postgres `xmax` semantics from `INSERT ... ON CONFLICT DO UPDATE RETURNING`; this is covered by unit semantics but still needs live Neon verification once credentials exist.
- `rowsSkipped` is returned by API/CLI persistence payloads but is not stored in `ingestion_runs` because the current schema has only inserted and updated counters.

## Next Checkpoint

Continue Phase 1 by configuring Cloud Postgres/Neon or, if credentials are still unavailable, improve local migration/status tooling and checkpoint the remaining remote verification gap.

## Commit Hash

Implementation commit: `5343a450adec3b426d9d51e8ab26dbbddfeda338`

## Git Tag

`phase-1-ingestion-mutation-accounting`
