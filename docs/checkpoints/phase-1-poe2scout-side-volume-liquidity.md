# Checkpoint: phase-1-poe2scout-side-volume-liquidity

## Phase

Phase 1: Postgres Data Foundation

## Objective

Use POE2Scout exchange-side `VolumeTraded` fields as a safe liquidity fallback when pair-level `Volume` is missing, while preserving drift diagnostics for malformed volume and stock fields.

## Completed Work

- Added a shared POE2Scout pair liquidity normalizer for pair `Volume`, side `VolumeTraded`, and side `HighestStock`.
- Kept pair-level `Volume` as the preferred `volumeEx` source.
- Added fallback to the maximum valid side `VolumeTraded` value when pair-level `Volume` is missing.
- Preserved the maximum valid side stock value as the exchange edge stock proxy.
- Counted malformed or negative pair volume, side volume, and side stock fields in the existing exchange liquidity drift note.
- Sorted top snapshot pairs with the same normalized liquidity value used by exchange edges.
- Added a no-network fixture covering missing pair volume, valid side volume, malformed side volume, valid side stock fallback, and finite edge confidence.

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

- Target source test passed: 1 file, 13 tests.
- Full test suite passed: 8 files, 73 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `--max-warnings=0`.
- Production build passed and generated all current app and API routes.
- `git diff --check` passed with only existing CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values.

## Data Verification

- `sources validate --format json` reported POE2Scout `ok` with 12 sample items, poe2db `ok` with 1 sample item, poe.ninja `degraded` on current public endpoint 400 responses, reference-only sources degraded, and GGG CX API disabled without credentials.
- `data refresh --dry-run --format json` reported `dryRun: true`, `localCacheWritten: false`, `postgresWritten: false`, 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7521 item history rows, 7521 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T14:00:00.000Z`, and latest snapshot hash `95ee6509b03e07ec00c420a4a7861366c57996a6eb989dcb0b74982c00def3ce`.
- The dry run reported POE2Scout `degraded` with notes for 32 skipped history points and 16 ignored item metadata fields. Current live data did not trigger side volume liquidity drift notes.
- `data audit --remote --local --format json` reported cached local counts: 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7520 item history rows, 7520 daily market stats, 30 raw samples, refreshed at `2026-06-09T12:14:09.255Z`, latest snapshot hour `2026-06-09T12:00:00.000Z`, and latest snapshot hash `09d830e95cb366548884850381e8b3a087b9a36f512569fad2d11499ccc86c03`.
- Remote and local warehouse comparisons remain `not_configured` because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## Strategy Test Result

No strategy algorithm changed in this checkpoint. Existing full test suite and build still passed.

## UI / Browser Verification

No UI rendering code changed. `npm.cmd run build` verified all app routes still compile and generate.

## Known Risks

- This checkpoint proves exchange liquidity normalization, tests, build, and dry-run data shape; it still does not prove live Cloud Postgres persistence.
- POE2Scout now treats malformed side `VolumeTraded` fields as exchange liquidity drift when those fields are present and unusable.
- Live POE2Scout can still introduce response changes outside known quantity, stock, volume, metadata, category, pagination, and history drift fields.
- `poe.ninja` remains degraded with current public endpoint behavior; POE2Scout remains the primary source.
- Cloud/local Postgres verification remains blocked until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.

## Next Checkpoint

Continue Phase 1 by configuring Postgres credentials for real migration and sync validation, or, while credentials remain unavailable, add more POE2Scout exchange-pair fixture coverage for rate, reverse-rate, and capacity edge cases that can affect scanner route sizing.

## Commit Hash

`d185e4bd0ff7fcfa7f1e70b5d53eda7a076f01fd`

## Git Tag

`phase-1-poe2scout-side-volume-liquidity`
