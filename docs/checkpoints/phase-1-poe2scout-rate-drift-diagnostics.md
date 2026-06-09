# Checkpoint: phase-1-poe2scout-rate-drift-diagnostics

## Phase

Phase 1: Postgres Data Foundation

## Objective

Make POE2Scout snapshot-pair rate ingestion explicit and diagnosable when `RelativePrice` fields are missing, blank, invalid, or non-positive, while preserving forward/reverse route-rate consistency for valid pairs.

## Completed Work

- Added required positive-number normalization for POE2Scout snapshot-pair `RelativePrice` fields.
- Added pair-level rate normalization so forward and reverse exchange edges share the same validated price basis.
- Counted skipped snapshot-pair rate fields separately from generic malformed snapshot-pair counts.
- Preserved valid forward/reverse edge generation when both relative prices are usable.
- Added fixture assertions that valid forward and reverse rates multiply to the expected two-leg `0.995 ** 2` discount.
- Added fixture coverage for a non-positive relative price field and its new diagnostic note.

## Changed Files

- `src/lib/sources/poe2scout.ts`
- `tests/unit/sources.test.ts`

## Database Migrations

No new migration. This checkpoint improves source normalization and diagnostic notes before live Postgres persistence is enabled.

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

- Target source test passed: 1 file, 13 tests.
- Full test suite passed: 8 files, 74 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `--max-warnings=0`.
- Production build passed and generated all current app and API routes.
- `git diff --check` passed with only existing CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values.

## Data Verification

- `sources validate --format json` reported POE2Scout `ok` with 12 sample items, poe2db `ok` with 1 sample item, poe.ninja `degraded` on current public endpoint 400 responses, reference-only sources degraded, and GGG CX API disabled without credentials.
- `data refresh --dry-run --format json` reported `dryRun: true`, `localCacheWritten: false`, `postgresWritten: false`, 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7521 item history rows, 7521 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T15:00:00.000Z`, and latest snapshot hash `2f6c551f1ffea79a28b63058455ca56f273c48e47b7f47e950ffaf141af16e49`.
- The dry run reported POE2Scout `degraded` with notes for 32 skipped history points and 16 ignored item metadata fields. Current live data did not trigger snapshot-pair rate drift notes.
- `data audit --remote --local --format json` reported cached local counts: 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7520 item history rows, 7520 daily market stats, 30 raw samples, refreshed at `2026-06-09T12:14:09.255Z`, latest snapshot hour `2026-06-09T12:00:00.000Z`, and latest snapshot hash `09d830e95cb366548884850381e8b3a087b9a36f512569fad2d11499ccc86c03`.
- Remote and local warehouse comparisons remain `not_configured` because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## Strategy Test Result

- Valid POE2Scout forward and reverse exchange edges now share a validated relative-price basis before graph strategy route math sees them.
- Existing source, strategy, benchmark, scanner, quant, dashboard, browser, backtest, and database tests still passed.

## UI / Browser Verification

No UI rendering code changed. `npm.cmd run build` verified all app routes still compile and generate.

## Known Risks

- This checkpoint proves source normalization, tests, build, and dry-run data shape; it still does not prove live Cloud Postgres persistence.
- Pair-rate diagnostics currently run only for the top 700 normalized-liquidity pairs that enter exchange-edge generation.
- `poe.ninja` remains degraded with current public endpoint behavior; POE2Scout remains the primary source.
- Cloud/local Postgres verification remains blocked until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.

## Next Checkpoint

Continue Phase 1 by configuring Postgres credentials for real migration and sync validation, or, while credentials remain unavailable, add more POE2Scout exchange-pair guardrails around duplicate directed edges and route graph deduplication.

## Commit Hash

`36c472ef9ece2914ae794ddca31a81f62f04129a`

## Git Tag

`phase-1-poe2scout-rate-drift-diagnostics`
