# Checkpoint: phase-1-github-cron-diagnostics

## Phase

Phase 1: Postgres Data Foundation

## Objective

Preserve structured cron refresh failure diagnostics in the hourly GitHub Actions fallback so missing required persistence configuration is actionable from scheduler logs.

## Completed Work

- Updated the hourly GitHub Actions fallback to capture the cron response body before evaluating the HTTP status.
- Preserved the protected `GET /api/cron/refresh?force=1&persist=required` path and bearer refresh secret contract.
- Normalized `REFRESH_URL` with `${REFRESH_URL%/}` so a trailing slash does not produce a double-slash cron URL.
- Documented that non-2xx cron responses now print structured action items before failing the workflow.
- Added unit coverage that locks the workflow to response-body diagnostics and the required persistence cron path.

## Changed Files

- `.github/workflows/refresh-market-cache.yml`
- `docs/checkpoints/phase-1-github-cron-diagnostics.md`
- `docs/deployment.md`
- `tests/unit/refresh.test.ts`
- `tests/unit/vercelConfig.test.ts`

## Runtime Data Updated

None. This checkpoint changes scheduler diagnostics, deployment documentation, and tests only.

## Database Migrations

None.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/refresh.test.ts tests/unit/vercelConfig.test.ts
git diff --check
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format json
```

## Verification Result

- Targeted cron/workflow tests passed: 2 files, 14 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 15 files, 138 tests.
- Production build passed.
- Final Phase verifier result: 12 pass, 0 warning, 3 blocked.
- Remaining Phase verifier blockers: `remote_sync_audit`, `local_sync_audit`, and `cron_readiness`.

## Data Verification

- Final Phase verifier generated at: `2026-06-11T08:37:18.763Z`.
- Dry-run ingestion evidence: 1129 assets, 1129 market snapshots, 2966 exchange pairs, 29 raw samples.
- Dry-run latest snapshot hour: `2026-06-11T08:00:00.000Z`.
- Dry-run latest snapshot hash: `9963d1a915e843274ec0c2443c3b56a8b0349f6bbf30df019bbfea0b0d2e809c`.
- Local saved cache freshness: `fresh`, age 33 minutes, target 60 minutes.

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
- The GitHub Actions fallback still fails intentionally until the production warehouse write path is configured; this checkpoint makes that failure more diagnosable.

## Next Checkpoint

Configure or validate the production Postgres path, then rerun `db migrate`, persisted refresh, remote sync audit, and `deploy smoke --require-phase-ready`.

## Commit Hash

Recorded by the git commit and production tag for this checkpoint.

## Git Tag

`phase-1-github-cron-diagnostics-prod`
