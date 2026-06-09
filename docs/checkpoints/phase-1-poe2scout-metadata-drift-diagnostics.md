# Checkpoint: phase-1-poe2scout-metadata-drift-diagnostics

## Phase

Phase 1: Postgres Data Foundation

## Objective

Make POE2Scout icon and item metadata ingestion resilient and diagnosable when item metadata fields arrive as blank strings, non-strings, invalid stack sizes, or malformed effect lists.

## Completed Work

- Added POE2Scout metadata normalization for item icon URLs, metadata icon URLs, base type, metadata name, description, stack sizes, and effects.
- Preserved usable metadata while dropping unusable scalar, icon, stack size, and effect values.
- Converted numeric string stack sizes to numbers.
- Treated blank optional strings as missing values instead of noisy drift.
- Applied the same normalized metadata to market snapshots and exchange pair edges.
- Counted skipped malformed metadata fields and surfaced the count in POE2Scout refresh notes.
- Added a no-network fixture covering invalid source icons, invalid metadata icons, blank optional strings, numeric stack-size strings, invalid stack sizes, invalid descriptions, malformed effect lists, and valid fallback metadata icons.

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

- Target source test passed: 1 file, 11 tests.
- Full test suite passed: 8 files, 71 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `--max-warnings=0`.
- Production build passed and generated all current app and API routes.
- `git diff --check` passed with only existing CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values.

## Data Verification

- `sources validate --format json` reported POE2Scout `ok`, poe2db `ok`, poe.ninja `degraded`, reference-only sources degraded, and GGG CX API disabled without credentials.
- `data refresh --dry-run --format json` reported `dryRun: true`, `localCacheWritten: false`, `postgresWritten: false`, 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7520 item history rows, 7520 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T13:00:00.000Z`, and latest snapshot hash `c5b8dbeb198e9e6b082793dc39f34aa4ad23663d865621090d55cbc2eb08e0c3`.
- The dry run reported POE2Scout `degraded` with notes for 33 skipped history points and 16 ignored item metadata fields.
- `data audit --remote --local --format json` reported cached local counts: 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7520 item history rows, 7520 daily market stats, 30 raw samples, refreshed at `2026-06-09T12:14:09.255Z`, latest snapshot hour `2026-06-09T12:00:00.000Z`, and latest snapshot hash `09d830e95cb366548884850381e8b3a087b9a36f512569fad2d11499ccc86c03`.
- Remote and local warehouse comparisons remain `not_configured` because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## Strategy Test Result

No strategy algorithm changed in this checkpoint. Existing full test suite and build still passed.

## UI / Browser Verification

No UI rendering code changed. `npm.cmd run build` verified all app routes still compile and generate.

## Known Risks

- This checkpoint tests metadata drift with compact fixtures and current live POE2Scout data; it still does not prove live Cloud Postgres persistence.
- POE2Scout now intentionally marks refresh results as `degraded` when malformed metadata fields are skipped, even if usable snapshots and metadata remain available.
- Live POE2Scout can still introduce response changes outside known icon and item metadata fields.
- `poe.ninja` remains degraded with current public endpoint behavior; POE2Scout remains the primary source.
- Cloud/local Postgres verification remains blocked until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.

## Next Checkpoint

Continue Phase 1 by configuring Postgres credentials for real migration and sync validation, or, while credentials remain unavailable, add explicit POE2Scout quantity/confidence normalization for invalid current quantity fields.

## Commit Hash

`11fcc14605b805feb1117d09db7c27eaf39e8dbf`

## Git Tag

`phase-1-poe2scout-metadata-drift-diagnostics`
