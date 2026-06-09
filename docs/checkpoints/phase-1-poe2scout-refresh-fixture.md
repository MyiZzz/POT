# Checkpoint: phase-1-poe2scout-refresh-fixture

## Phase

Phase 1: Postgres Data Foundation

## Objective

Add fixture coverage for POE2Scout refresh normalization so response shape changes are caught before they corrupt market snapshots, exchange pairs, item metadata, icons, history, or raw sample persistence.

## Completed Work

- Added a no-network `poe2ScoutAdapter.refresh` test with mocked POE2Scout league, category, currency, unique, and snapshot-pair responses.
- Covered string-shaped numeric fields for current price, quantity, relative prices, and volume.
- Verified normalized currency snapshots preserve category, subcategory, icon URL fallback, Exalted/Divine/Chaos prices, supply, metadata, and hourly history.
- Verified normalized unique snapshots preserve category, type-derived subcategory, metadata icon fallback, chanceable metadata, price, and supply.
- Verified snapshot pairs produce both forward and reverse exchange edges with volume and stock proxies.
- Verified raw samples are captured for league, category discovery, currency pages, unique pages, and snapshot pairs.

## Changed Files

- `tests/unit/sources.test.ts`

## Database Migrations

No new migration. This checkpoint protects the existing Phase 1 ingestion normalization path.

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

- Target source test passed: 1 file, 5 tests.
- Full test suite passed: 8 files, 65 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `--max-warnings=0`.
- Production build passed and generated all current app and API routes.
- `git diff --check` passed with only existing CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values.

## Data Verification

- `sources validate --format json` reported POE2Scout `ok`, poe2db `ok`, poe.ninja `degraded`, reference-only sources degraded, and GGG CX API disabled without credentials.
- `data refresh --dry-run --format json` reported `dryRun: true`, `localCacheWritten: false`, `postgresWritten: false`, 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7520 item history rows, 7520 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T11:00:00.000Z`, and latest snapshot hash `24f866d5727480ef2622c0e32918f00ac1cb41bfa850240f4619f6cc1fc8f534`.
- `data audit --remote --local --format json` reported cached local counts: 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7519 item history rows, 7519 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T08:00:00.000Z`, and latest snapshot hash `a9de4ae1c98e9967eb38c6efa5e1ddb70e9452669ec3365559c8c4366452a95f`.
- Remote and local warehouse comparisons remain `not_configured` because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## Strategy Test Result

No strategy algorithm changed in this checkpoint. Existing full test suite and build still passed.

## UI / Browser Verification

No UI rendering code changed. `npm.cmd run build` verified all app routes still compile and generate.

## Known Risks

- This checkpoint catches adapter normalization regressions but does not prove live Cloud Postgres persistence.
- Live POE2Scout data can still add fields or categories not represented in this compact fixture; live `sources validate` and dry-run refresh remain part of each checkpoint.
- `poe.ninja` remains degraded with current public endpoint behavior; POE2Scout remains the primary source.
- Cloud/local Postgres verification remains blocked until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.

## Next Checkpoint

Continue Phase 1 by configuring Postgres credentials for real migration and sync validation, or, while credentials remain unavailable, add more fixture-backed ingestion shape coverage for pagination and degraded POE2Scout category/pair responses.

## Commit Hash

`7e08a45ae5b097276e87e8b7da01d38414cce64a`

## Git Tag

`phase-1-poe2scout-refresh-fixture`
