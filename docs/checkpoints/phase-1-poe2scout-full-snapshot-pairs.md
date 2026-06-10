# Checkpoint: phase-1-poe2scout-full-snapshot-pairs

## Phase

Phase 1: Postgres Data Foundation

## Objective

Remove the fixed POE2Scout SnapshotPairs truncation so ingestion can evaluate the full live exchange-pair surface instead of only the highest-liquidity subset.

## Completed Work

- Removed the fixed top-700 SnapshotPairs cap from the POE2Scout source adapter.
- Preserved liquidity ordering before normalization so deterministic pair processing remains stable.
- Added regression coverage that builds 701 ordered SnapshotPairs and verifies the lowest-liquidity tail pair is still emitted in both directed edge directions.

## Changed Files

- `src/lib/sources/poe2scout.ts`
- `tests/unit/sources.test.ts`

## Database Migrations

None. This checkpoint only changes POE2Scout source normalization and tests.

## Commands Run

```bash
curl.exe -fsSL --max-time 30 https://api.poe2scout.com/api/poe2/Leagues/Runes%20of%20Aldur/SnapshotPairs
npm.cmd test -- tests/unit/sources.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format json
```

## Verification Result

- Live POE2Scout SnapshotPairs returned 2270 rows with both currencies present during the pre-change audit.
- The previous fixed cap could process only 700 SnapshotPairs, producing at most 1400 directed exchange edges from that endpoint.
- Targeted source tests passed: 1 file and 18 tests.
- Full unit tests passed: 10 files and 110 tests.
- Typecheck, lint, and production build passed.
- Phase verifier completed with 9 pass, 0 warning, and 3 blocked external-readiness checks.

## Data Verification

- Current Phase 1 dry-run ingestion produced 1129 assets, 1129 market snapshots, 3096 exchange pairs, 7181 item history rows, 7181 daily market stats rows, and 29 raw samples.
- The latest dry-run snapshot hash was `e69805d3ec574138b693ade31b95558b6cccbb0054b5e72f073f15f9453dc00a`.
- The dry-run exchange-pair count is higher than the prior local cache audit's 1400 exchange pairs, matching the expected effect of removing the fixed POE2Scout pair cap.

## Strategy Test Result

Not a strategy-scanner change. Existing strategy behavior is unaffected except that downstream scans can receive a broader exchange graph once ingestion uses the refreshed data.

## UI / Browser Verification

No UI change.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- Full SnapshotPairs ingestion increases dry-run and persisted exchange-pair volume; Postgres persistence should be monitored once `DATABASE_URL` is configured.
- Live full warehouse persistence remains blocked until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.
- Hourly Vercel Cron remains blocked by the current deployed cron schedule and plan capability unless the GitHub Actions hourly fallback remains configured.

## Next Checkpoint

Continue Phase 1 by connecting real Postgres credentials, applying migrations, and verifying local/remote sync against the full POE2Scout exchange-pair surface.

## Commit Hash

Recorded by the git commit and production tag for this checkpoint.

## Git Tag

`phase-1-poe2scout-full-snapshot-pairs-prod`
