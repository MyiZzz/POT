# Checkpoint: phase-1-sync-pull-safe-write

## Phase

Phase 1: Postgres Data Foundation

## Objective

Make `sync pull --write` safer by preventing accidental local cache replacement when local/warehouse comparison evidence recommends merge, skip, or investigation.

## Completed Work

- Added a `forceWrite` option to `runSyncPull`.
- Refused unsafe replace writes when comparison recommends `merge`, `skip`, or `investigate`.
- Kept `--merge` as the normal path for preserving local-only cache rows.
- Added CLI `--force` plumbing for intentional replacement after manual audit.
- Updated CLI usage text for `sync pull --write [--merge|--force]`.
- Added unit coverage for pulled-ahead merge recommendations and local-ahead skip recommendations.

## Changed Files

- `src/lib/db/syncPull.ts`
- `src/cli/index.ts`
- `tests/unit/db.test.ts`

## Database Migrations

None. This checkpoint changes sync-pull write safety only.

## Commands Run

```bash
npm.cmd test -- tests/unit/db.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format json
```

## Verification Result

- Targeted database tests passed: 1 file and 36 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `eslint . --max-warnings=0`.
- Full test suite passed: 10 files and 108 tests.
- Production build passed and generated the current app/API route graph.
- Phase 1 verifier remained at 9 pass, 0 warning, and 3 blocked.

## Data Verification

- Not an ingestion or migration change.
- Phase 1 verifier still confirms source validation, dry-run ingestion, migration dry-runs, row count audit, latest snapshot audit, raw sample audit, degraded-source handling, and idempotent upsert unit evidence.
- Remote warehouse sync remains blocked because `DATABASE_URL` is not configured.
- Local warehouse sync remains blocked because `POT_LOCAL_DATABASE_URL` is not configured.
- Protected hourly cron readiness remains blocked by missing database configuration and the Vercel hourly cron plan requirement.

## Strategy Test Result

Not a strategy-scanner change. Existing strategy tests remained covered by the full suite.

## UI / Browser Verification

No UI change. `npm.cmd run build` verified the Next app and route graph.

## Sync Pull Safety Result

- `sync pull --write` now refuses replacement when the pulled warehouse is newer and comparison recommends `--merge`.
- `sync pull --write` now refuses replacement when the local cache is newer and comparison recommends skipping the write.
- `--merge` remains the normal safe write mode for preserving local-only cache rows.
- `--force` is available for intentional replacement after manual audit.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- Live warehouse pulls remain unverified until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.
- `--force` is intentionally sharp and should only be used after inspecting the comparison output.
- Hourly Vercel Cron remains blocked by the current deployed cron schedule and plan capability.

## Next Checkpoint

Continue Phase 1 by reducing the remaining external blockers: configure warehouse connection strings, apply migrations, and verify cloud/local sync against real Postgres.

## Commit Hash

Recorded by the git commit and production tag for this checkpoint.

## Git Tag

`phase-1-sync-pull-safe-write-prod`
