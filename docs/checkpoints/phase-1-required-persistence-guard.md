# Checkpoint: phase-1-required-persistence-guard

## Phase

Phase 1: Postgres Data Foundation

## Objective

Prevent production refresh checks from reporting success when `persist=required` is requested but Postgres persistence was skipped because the market cache was already fresh.

## Completed Work

- Updated `refreshMarketCache` so the fresh-cache path still attempts Postgres persistence when the selected persistence mode requires or enables it.
- Preserved cache reuse for fresh market data while making `persist=required` prove the warehouse write path.
- Added a regression test that clears `DATABASE_URL`, forces file storage, treats the saved cache as fresh, and verifies required persistence throws instead of returning skipped success.
- Documented that `GET /api/cron/refresh?persist=required` is strict even when the cache is already fresh.

## Changed Files

- `docs/deployment.md`
- `docs/checkpoints/phase-1-required-persistence-guard.md`
- `src/lib/refresh/marketCache.ts`
- `tests/unit/refresh.test.ts`

## Runtime Data Updated

None. This checkpoint changes refresh semantics and tests only.

## Database Migrations

None.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/refresh.test.ts tests/unit/phaseVerification.test.ts tests/unit/cli.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test -- tests/unit/refresh.test.ts
npm.cmd --silent test -- tests/unit/cli.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format json
```

## Verification Result

- Typecheck passed.
- Lint passed.
- Full unit suite passed: 14 files, 136 tests.
- Production build passed.
- Final Phase verifier result: 12 pass, 0 warning, 3 blocked.
- Remaining Phase verifier blockers: `remote_sync_audit`, `local_sync_audit`, and `cron_readiness`.

## Data Verification

- Final Phase verifier generated at: `2026-06-11T07:48:49.437Z`.
- Dry-run ingestion evidence: 1129 assets, 1129 market snapshots, 3002 exchange pairs, 29 raw samples.
- Dry-run latest snapshot hour: `2026-06-11T07:00:00.000Z`.
- Dry-run latest snapshot hash: `45045ddc957a6a5dec96a116f1b466571113f40374ccb969ff2527c1e5f64ecd`.
- Local saved cache freshness: `fresh`, age 48 minutes, target 60 minutes.

## Strategy Test Result

Not applicable. Strategy logic was not changed.

## UI / Browser Verification

No UI code changed.

## Production Deployment Verification

To be recorded after the connected Vercel production deployment completes.

## Known Risks

- Cloud Postgres remains unavailable until `DATABASE_URL` is configured.
- Local Postgres sync remains unavailable until `POT_LOCAL_DATABASE_URL` is configured.
- Vercel hourly cron remains plan-limited unless the project is upgraded or the GitHub Actions fallback remains configured.

## Next Checkpoint

Configure or validate the production Postgres path, then rerun `db migrate`, persisted refresh, remote sync audit, and `deploy smoke --require-phase-ready`.

## Commit Hash

Recorded by the git commit and production tag for this checkpoint.

## Git Tag

`phase-1-required-persistence-guard-prod`
