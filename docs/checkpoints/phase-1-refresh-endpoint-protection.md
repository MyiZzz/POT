# Checkpoint: phase-1-refresh-endpoint-protection

## Phase

Phase 1: Postgres Data Foundation

## Objective

Remove the unprotected manual market refresh path by applying the same refresh secret policy used by the cron refresh endpoint.

## Completed Work

- Added a shared refresh authorization helper for `CRON_SECRET` / `POE2ARB_REFRESH_SECRET`.
- Updated `/api/cron/refresh` to reuse the shared helper without changing its refresh behavior.
- Updated `/api/refresh` so production and configured environments require the refresh secret before running ingestion.
- Added helper and route-level unit coverage for unauthorized manual refresh requests.

## Changed Files

- `src/lib/refresh/auth.ts`
- `src/app/api/cron/refresh/route.ts`
- `src/app/api/refresh/route.ts`
- `tests/unit/refresh.test.ts`
- `docs/checkpoints/phase-1-refresh-endpoint-protection.md`

## Database Migrations

None.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/refresh.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- sources validate --format json
npm.cmd --silent run cli -- data refresh --dry-run --format json
npm.cmd --silent run cli -- phase verify --include-unit-tests --format json
```

## Verification Result

- Refresh unit test file passed: 9 tests.
- Full unit suite passed: 11 files, 118 tests.
- Typecheck passed.
- Lint passed.
- Production build passed.
- Final Phase verifier result: 10 pass, 0 warning, 3 blocked.

## Data Verification

- Final Phase verifier dry-run reported 1129 assets, 1129 market snapshots, 3132 exchange pairs, 7335 item history rows, 7335 daily market stats rows, and 29 raw samples.
- Final Phase verifier latest dry-run snapshot hour: `2026-06-10T04:00:00.000Z`.
- Final Phase verifier latest dry-run hash: `ec2a040b26ab4bec63ab201659c05d6c53da50b2e0f063d73db50317c985fea7`.
- Independent dry-run after a transient source abort reported full-scale ingestion evidence with 1129 market snapshots and 3132 exchange pairs.

## Strategy Test Result

No strategy scoring logic changed. The full unit suite and Phase verifier idempotent upsert subset passed.

## UI / Browser Verification

No UI change. Route protection is API/server-side only.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- The verifier briefly observed transient upstream aborts from market sources during this checkpoint; retry evidence recovered full dry-run ingestion.
- Cloud Postgres remains unavailable until `DATABASE_URL` is configured.
- Local warehouse sync remains unavailable until `POT_LOCAL_DATABASE_URL` is configured.
- Hourly Vercel Cron remains plan-limited; the GitHub Actions hourly fallback still depends on `CRON_SECRET`, `REFRESH_URL`, and production `DATABASE_URL`.

## Next Checkpoint

Continue Phase 1 by configuring the remote and local Postgres connection strings, applying migrations, and verifying local/remote sync against the authoritative warehouse.

## Commit Hash

Recorded by the git commit and production tag for this checkpoint.

## Git Tag

`phase-1-refresh-endpoint-protection-prod`
