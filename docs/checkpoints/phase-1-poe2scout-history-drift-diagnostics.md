# Checkpoint: phase-1-poe2scout-history-drift-diagnostics

## Phase

Phase 1: Postgres Data Foundation

## Objective

Make POE2Scout hourly history ingestion resilient and diagnosable when `PriceLogs` contain null points, non-object points, missing times, invalid times, or non-positive prices.

## Completed Work

- Treated POE2Scout `PriceLogs` as untrusted runtime data instead of assuming typed history points.
- Added history normalization that preserves valid points with parseable timestamps and positive prices.
- Converted numeric string prices and quantities where valid.
- Omitted invalid quantity values without dropping otherwise valid history price points.
- Counted and reported skipped malformed history points in POE2Scout refresh notes.
- Fixed a live dry-run failure caused by a null `PriceLogs` point.
- Added a no-network fixture covering null history points, non-object history points, missing times, invalid times, non-positive prices, numeric strings, and invalid quantities.

## Changed Files

- `src/lib/sources/poe2scout.ts`
- `tests/unit/sources.test.ts`

## Database Migrations

No new migration. This checkpoint improves source-shape normalization before live Postgres persistence is enabled.

## Commands Run

```bash
npm.cmd test -- tests/unit/sources.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- sources validate --format json
npm.cmd --silent run cli -- data refresh --dry-run --format json
npm.cmd --silent run cli -- data audit --remote --local --format json
git diff --check
git diff -U0 | Select-String -Pattern 'DATABASE_URL|POT_LOCAL_DATABASE_URL|CRON_SECRET|VERCEL|TOKEN|SECRET|PASSWORD|PRIVATE KEY|BEGIN RSA|BEGIN OPENSSH' -CaseSensitive
```

## Verification Result

- Target source test passed: 1 file, 10 tests.
- Full test suite passed: 8 files, 70 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `--max-warnings=0`.
- Production build passed and generated all current app and API routes.
- `git diff --check` passed with only existing CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values.

## Data Verification

- `sources validate --format json` reported POE2Scout `ok`, poe2db `ok`, poe.ninja `degraded`, reference-only sources degraded, and GGG CX API disabled without credentials.
- `data refresh --dry-run --format json` reported `dryRun: true`, `localCacheWritten: false`, `postgresWritten: false`, 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7520 item history rows, 7520 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T13:00:00.000Z`, and latest snapshot hash `0145377dc08801423218b27ef2c1c6b0aa04aaabdd91f02b092d4d3082342bcb`.
- The dry run reported POE2Scout `degraded` with the note `POE2 Scout skipped 33 history points with missing times, invalid times, or non-positive prices.`
- `data audit --remote --local --format json` reported cached local counts: 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7520 item history rows, 7520 daily market stats, 30 raw samples, refreshed at `2026-06-09T12:14:09.255Z`, latest snapshot hour `2026-06-09T12:00:00.000Z`, and latest snapshot hash `09d830e95cb366548884850381e8b3a087b9a36f512569fad2d11499ccc86c03`.
- Remote and local warehouse comparisons remain `not_configured` because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## Strategy Test Result

No strategy algorithm changed in this checkpoint. Existing full test suite and build still passed.

## UI / Browser Verification

No UI rendering code changed. `npm.cmd run build` verified all app routes still compile and generate.

## Known Risks

- This checkpoint tests history drift with compact fixtures and current live POE2Scout data; it still does not prove live Cloud Postgres persistence.
- POE2Scout now intentionally marks refresh results as `degraded` when malformed history points are skipped, even if usable snapshots and history rows remain available.
- Live POE2Scout can still introduce response changes outside `PriceLogs`.
- `poe.ninja` remains degraded with current public endpoint behavior; POE2Scout remains the primary source.
- Cloud/local Postgres verification remains blocked until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.

## Next Checkpoint

Continue Phase 1 by configuring Postgres credentials for real migration and sync validation, or, while credentials remain unavailable, add POE2Scout metadata-shape coverage for icon and item metadata drift.

## Commit Hash

`036253d836e89e36822bd7607a19585562fbf4fb`

## Git Tag

`phase-1-poe2scout-history-drift-diagnostics`
