# Checkpoint: phase-1-cron-warehouse-status

## Phase

Phase 1: Postgres data foundation.

## Objective

Make production refresh ready to persist into the Postgres warehouse once `DATABASE_URL` is configured, and expose a safe ingestion status API.

## Completed Work

- Added automatic Postgres persistence to `refreshMarketCache()` in `auto` mode.
- Updated `/api/cron/refresh` to persist with mode `cron` when a database is configured.
- Added `/api/cron/refresh?persist=required` for stricter DB verification runs.
- Added `/api/ingestion` for operational status across cache, latest strategies, backtest cache, and public DB migration/table status.
- Redacted database URLs and raw connection errors from public status output.
- Corrected refresh API responses to return `manualOnly: true`.
- Added tests for Postgres persistence mode selection, deterministic upsert SQL, repeated persistence run IDs, and public DB redaction.
- Updated README, architecture, and deployment docs.

## Changed Files

- `README.md`
- `docs/architecture.md`
- `docs/deployment.md`
- `src/app/api/cron/refresh/route.ts`
- `src/app/api/ingestion/route.ts`
- `src/app/api/refresh/route.ts`
- `src/lib/ingestion/status.ts`
- `src/lib/refresh/marketCache.ts`
- `tests/unit/db.test.ts`
- `tests/unit/refresh.test.ts`

## Database Migrations

No new migration. Uses `0001_postgres_foundation`.

## Commands Run

```bash
npm exec --package vercel@54.9.1 -- vercel env ls
npm run typecheck
npm test
npm run lint
npm run build
npm run cli -- db status --format json
npm run cli -- data audit --format json
npm run cli -- sources validate --format json
```

## Verification Result

- `npm run typecheck`: passed.
- `npm test`: passed, 5 files and 17 tests.
- `npm run lint`: passed.
- `npm run build`: passed and included `/api/ingestion`.
- `db status`: passed; reported `DATABASE_URL` unconfigured and migration pending.
- `data audit`: passed; local cache reported 550 assets, 385 market snapshots, 1400 exchange pairs, and 14 raw samples.
- `sources validate`: passed with POE2Scout `ok`, poe2db `ok`, poe.ninja `degraded`, and reference-only sources isolated.
- `vercel env ls`: confirmed no `DATABASE_URL` is configured in the connected Vercel project.

## Strategy Test Result

Existing strategy tests passed as part of `npm test`.

## UI / Browser Verification

`npm run build` passed and generated the new `/api/ingestion` route. Production smoke test should be run after deployment.

## Known Risks

- Cloud Postgres/Neon remains unverified because `DATABASE_URL` is absent locally and in Vercel.
- `db migrate`, `data refresh --persist-postgres`, and `/api/cron/refresh?persist=required` still require a real database before Phase 1 can be complete.
- npm audit still reports 2 moderate vulnerabilities; no forced dependency upgrade was applied.
- poe.ninja remains degraded-safe due current endpoint validation errors.

## Next Checkpoint

Configure a cloud Postgres/Neon `DATABASE_URL`, run `db migrate`, run `/api/cron/refresh?persist=required`, and verify remote row counts plus repeated idempotent refresh behavior.

## Commit Hash

Implementation commit: `4b1483deefda63d4a5753a02caeea17e23096d3d`

## Git Tag

`phase-1-cron-warehouse-status`
