# Checkpoint: phase-1-poe2scout-malformed-row-diagnostics

## Phase

Phase 1: Postgres Data Foundation

## Objective

Make POE2Scout ingestion diagnosable when live API rows contain missing prices, non-positive prices, or malformed snapshot-pair rates, without dropping valid rows from the same refresh.

## Completed Work

- Added runtime counters for skipped POE2Scout currency rows with missing or non-positive prices.
- Added runtime counters for skipped POE2Scout unique rows with missing or non-positive prices.
- Added runtime counters for malformed snapshot pairs when neither forward nor reverse exchange edge can be normalized.
- Added source health notes that report the skipped row and pair counts.
- Preserved existing valid market snapshots and exchange edges when malformed rows are present.
- Added a no-network fixture test covering mixed valid and invalid currency items, unique items, and snapshot pairs.

## Changed Files

- `src/lib/sources/poe2scout.ts`
- `tests/unit/sources.test.ts`

## Database Migrations

No new migration. This checkpoint improves POE2Scout ingestion diagnostics before live Postgres persistence is enabled.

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

- Target source test passed: 1 file, 8 tests.
- Full test suite passed: 8 files, 68 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `--max-warnings=0`.
- Production build passed and generated all current app and API routes.
- `git diff --check` passed with only existing CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values.

## Data Verification

- `sources validate --format json` reported POE2Scout `ok`, poe2db `ok`, poe.ninja `degraded`, reference-only sources degraded, and GGG CX API disabled without credentials.
- `data refresh --dry-run --format json` reported `dryRun: true`, `localCacheWritten: false`, `postgresWritten: false`, 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7520 item history rows, 7520 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T12:00:00.000Z`, and latest snapshot hash `d4e6c36f491563ba963afd28e3197f25e469cbb191825bfe62e7e456cf74baf3`.
- `data audit --remote --local --format json` reported cached local counts: 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7520 item history rows, 7520 daily market stats, 30 raw samples, refreshed at `2026-06-09T12:14:09.255Z`, latest snapshot hour `2026-06-09T12:00:00.000Z`, and latest snapshot hash `09d830e95cb366548884850381e8b3a087b9a36f512569fad2d11499ccc86c03`.
- Remote and local warehouse comparisons remain `not_configured` because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## Strategy Test Result

No strategy algorithm changed in this checkpoint. Existing full test suite and build still passed.

## UI / Browser Verification

No UI rendering code changed. `npm.cmd run build` verified all app routes still compile and generate.

## Known Risks

- This checkpoint tests malformed row handling with compact fixtures; it still does not prove live Cloud Postgres persistence.
- Live POE2Scout can still introduce new categories, fields, or edge cases not represented in the fixture set.
- The diagnostic notes intentionally mark a source as `degraded` only when skipped invalid data appears in a refresh that still has usable snapshots.
- `poe.ninja` remains degraded with current public endpoint behavior; POE2Scout remains the primary source.
- Cloud/local Postgres verification remains blocked until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.

## Next Checkpoint

Continue Phase 1 by configuring Postgres credentials for real migration and sync validation, or, while credentials remain unavailable, add source-shape coverage for new POE2Scout categories and schema drift.

## Commit Hash

`38b7f2a1e905248a8c1d40b6eee6274181d1c938`

## Git Tag

`phase-1-poe2scout-malformed-row-diagnostics`
