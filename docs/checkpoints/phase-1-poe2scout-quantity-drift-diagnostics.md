# Checkpoint: phase-1-poe2scout-quantity-drift-diagnostics

## Phase

Phase 1: Postgres Data Foundation

## Objective

Make POE2Scout quantity and exchange liquidity ingestion resilient and diagnosable when current quantity, pair volume, or stock fields arrive as invalid strings, negative values, blank values, or malformed source fields.

## Completed Work

- Added explicit non-negative numeric normalization for POE2Scout `CurrentQuantity`, snapshot pair `Volume`, and exchange-side `HighestStock`.
- Prevented invalid or negative item quantities from producing negative volume, supply, demand, or `NaN` confidence values.
- Preserved usable price snapshots when optional quantity fields are missing or unusable.
- Prevented invalid or negative exchange-pair volume from producing `NaN` confidence.
- Preserved valid stock from either exchange side while dropping malformed stock values.
- Sorted top snapshot pairs with normalized safe volume values.
- Counted skipped item quantity fields and skipped exchange liquidity fields in POE2Scout refresh notes.
- Added a no-network fixture covering negative item quantity, non-numeric unique quantity, negative pair volume, malformed stock, valid fallback stock, and finite confidence.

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

- Target source test passed: 1 file, 12 tests.
- Full test suite passed: 8 files, 72 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `--max-warnings=0`.
- Production build passed and generated all current app and API routes.
- `git diff --check` passed with only existing CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values.

## Data Verification

- `sources validate --format json` reported POE2Scout `ok` with 12 sample items, poe2db `ok` with 1 sample item, poe.ninja `degraded` on current public endpoint 400 responses, reference-only sources degraded, and GGG CX API disabled without credentials.
- `data refresh --dry-run --format json` reported `dryRun: true`, `localCacheWritten: false`, `postgresWritten: false`, 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7521 item history rows, 7521 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T14:00:00.000Z`, and latest snapshot hash `d2095f0241706ab632f0bc1e4e1349d4b251704c941154ef837cf62baaf1b7a5`.
- The dry run reported POE2Scout `degraded` with notes for 32 skipped history points and 16 ignored item metadata fields. Current live data did not trigger new quantity or liquidity drift notes.
- `data audit --remote --local --format json` reported cached local counts: 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7520 item history rows, 7520 daily market stats, 30 raw samples, refreshed at `2026-06-09T12:14:09.255Z`, latest snapshot hour `2026-06-09T12:00:00.000Z`, and latest snapshot hash `09d830e95cb366548884850381e8b3a087b9a36f512569fad2d11499ccc86c03`.
- Remote and local warehouse comparisons remain `not_configured` because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## Strategy Test Result

No strategy algorithm changed in this checkpoint. Existing full test suite and build still passed.

## UI / Browser Verification

No UI rendering code changed. `npm.cmd run build` verified all app routes still compile and generate.

## Known Risks

- This checkpoint proves source normalization, tests, build, and dry-run data shape; it still does not prove live Cloud Postgres persistence.
- POE2Scout now intentionally marks refresh results as `degraded` when invalid quantity or liquidity fields are skipped.
- Live POE2Scout can still introduce response changes outside known quantity, stock, volume, metadata, category, pagination, and history drift fields.
- `poe.ninja` remains degraded with current public endpoint behavior; POE2Scout remains the primary source.
- Cloud/local Postgres verification remains blocked until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.

## Next Checkpoint

Continue Phase 1 by configuring Postgres credentials for real migration and sync validation, or, while credentials remain unavailable, keep hardening POE2Scout exchange and history drift coverage around live response fields that can affect scanner liquidity.

## Commit Hash

`30a600ffc0ca1cd35d2c71dc739261cd24114984`

## Git Tag

`phase-1-poe2scout-quantity-drift-diagnostics`
