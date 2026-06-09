# Checkpoint: phase-1-poe2scout-category-drift-diagnostics

## Phase

Phase 1: Postgres Data Foundation

## Objective

Make POE2Scout category discovery resilient and diagnosable when the categories endpoint returns duplicate, blank, or otherwise unusable `ApiId` values.

## Completed Work

- Added shared POE2Scout category `ApiId` normalization with ignored-row and duplicate-count diagnostics.
- Preserved dynamic category discovery for all usable currency and unique category ids.
- Kept built-in currency category fallback when a successful categories response has no usable currency category ids.
- Added a degraded refresh note when unique category discovery has no usable ids, so unique ingestion does not silently disappear.
- Added a no-network refresh fixture covering duplicate category ids, blank category ids, usable currency categories, and usable unique categories.
- Verified valid snapshots from the same refresh are still preserved.

## Changed Files

- `src/lib/sources/poe2scout.ts`
- `tests/unit/sources.test.ts`

## Database Migrations

No new migration. This checkpoint improves source-shape diagnostics before live Postgres persistence is enabled.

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

- Target source test passed: 1 file, 9 tests.
- Full test suite passed: 8 files, 69 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `--max-warnings=0`.
- Production build passed and generated all current app and API routes.
- `git diff --check` passed with only existing CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values.

## Data Verification

- `sources validate --format json` reported POE2Scout `ok`, poe2db `ok`, poe.ninja `degraded`, reference-only sources degraded, and GGG CX API disabled without credentials.
- `data refresh --dry-run --format json` reported `dryRun: true`, `localCacheWritten: false`, `postgresWritten: false`, 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7520 item history rows, 7520 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T12:00:00.000Z`, and latest snapshot hash `e49b39db666689a65a046f4c1c8f8b84f1d16e0fa537edec996890f666307a7a`.
- `data audit --remote --local --format json` reported cached local counts: 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7520 item history rows, 7520 daily market stats, 30 raw samples, refreshed at `2026-06-09T12:14:09.255Z`, latest snapshot hour `2026-06-09T12:00:00.000Z`, and latest snapshot hash `09d830e95cb366548884850381e8b3a087b9a36f512569fad2d11499ccc86c03`.
- Remote and local warehouse comparisons remain `not_configured` because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## Strategy Test Result

No strategy algorithm changed in this checkpoint. Existing full test suite and build still passed.

## UI / Browser Verification

No UI rendering code changed. `npm.cmd run build` verified all app routes still compile and generate.

## Known Risks

- This checkpoint tests category drift with compact fixtures; it still does not prove live Cloud Postgres persistence.
- Live POE2Scout can still introduce response changes outside duplicate or blank category ids.
- Successful category drift now intentionally degrades the source health when notes are present, even if usable rows remain.
- `poe.ninja` remains degraded with current public endpoint behavior; POE2Scout remains the primary source.
- Cloud/local Postgres verification remains blocked until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.

## Next Checkpoint

Continue Phase 1 by configuring Postgres credentials for real migration and sync validation, or, while credentials remain unavailable, add deeper POE2Scout source-shape coverage for item metadata and history field drift.

## Commit Hash

`0b68f7e0fe1f2341c46d7e514009bf88c016559a`

## Git Tag

`phase-1-poe2scout-category-drift-diagnostics`
