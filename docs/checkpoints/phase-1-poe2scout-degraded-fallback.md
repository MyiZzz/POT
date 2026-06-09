# Checkpoint: phase-1-poe2scout-degraded-fallback

## Phase

Phase 1: Postgres Data Foundation

## Objective

Protect POE2Scout ingestion when category discovery or snapshot-pair endpoints are unavailable, so refresh runs remain degraded but usable instead of silently dropping all market snapshots.

## Completed Work

- Added a no-network `poe2ScoutAdapter.refresh` test for category discovery failure.
- Verified the adapter falls back to all built-in POE2Scout currency categories.
- Verified usable fallback category snapshots are still normalized when discovery fails.
- Verified snapshot-pair endpoint failure leaves exchange edges empty, records raw samples, and marks source health as degraded.
- Verified degraded notes include both category fallback and snapshot-pair failure context.
- Verified raw samples preserve HTTP 404 and HTTP 400 failure excerpts for later warehouse audit.

## Changed Files

- `tests/unit/sources.test.ts`

## Database Migrations

No new migration. This checkpoint protects the existing Phase 1 POE2Scout ingestion fallback path.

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

- Target source test passed: 1 file, 6 tests.
- Full test suite passed: 8 files, 66 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `--max-warnings=0`.
- Production build passed and generated all current app and API routes.
- `git diff --check` passed with only existing CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values.

## Data Verification

- `sources validate --format json` reported POE2Scout `ok`, poe2db `ok`, poe.ninja `degraded`, reference-only sources degraded, and GGG CX API disabled without credentials.
- `data refresh --dry-run --format json` reported `dryRun: true`, `localCacheWritten: false`, `postgresWritten: false`, 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7520 item history rows, 7520 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T12:00:00.000Z`, and latest snapshot hash `59d1a3c2b06497750f57e66e96296705f2384176f6c19745d5a307a3c31d59f7`.
- `data audit --remote --local --format json` reported cached local counts: 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7519 item history rows, 7519 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T08:00:00.000Z`, and latest snapshot hash `a9de4ae1c98e9967eb38c6efa5e1ddb70e9452669ec3365559c8c4366452a95f`.
- Remote and local warehouse comparisons remain `not_configured` because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## Strategy Test Result

No strategy algorithm changed in this checkpoint. Existing full test suite and build still passed.

## UI / Browser Verification

No UI rendering code changed. `npm.cmd run build` verified all app routes still compile and generate.

## Known Risks

- This checkpoint tests degraded adapter behavior with fixtures; it still does not prove live Cloud Postgres persistence.
- Live POE2Scout pagination and partial category failures can still expose new edge cases not represented by this compact degraded fixture.
- `poe.ninja` remains degraded with current public endpoint behavior; POE2Scout remains the primary source.
- Cloud/local Postgres verification remains blocked until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.

## Next Checkpoint

Continue Phase 1 by configuring Postgres credentials for real migration and sync validation, or, while credentials remain unavailable, add fixture-backed coverage for POE2Scout pagination and partial per-category failures.

## Commit Hash

`5ac68d36d47168f926ca72c1d88aa8fc21dcdd24`

## Git Tag

`phase-1-poe2scout-degraded-fallback`
