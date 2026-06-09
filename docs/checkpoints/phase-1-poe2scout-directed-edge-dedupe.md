# Checkpoint: phase-1-poe2scout-directed-edge-dedupe

## Phase

Phase 1: Postgres Data Foundation

## Objective

Collapse duplicate directed POE2Scout exchange edges before state persistence and ensure exchange graph construction deduplicates directed routes before max-edge truncation.

## Completed Work

- Added POE2Scout directed exchange-edge deduplication keyed by source, league, realm, capture time, and directed asset pair.
- Selected the strongest duplicate source edge by confidence first, then liquidity capacity from `volumeEx` or `stock`.
- Added a POE2Scout diagnostic note when duplicate directed exchange edges are collapsed.
- Added graph-level directed edge deduplication before confidence filtering, capacity sorting, and `maxEdges` truncation.
- Updated graph capacity ordering to fall back from `volumeEx` to `stock`.
- Added source fixture coverage for duplicate snapshot pairs and graph fixture coverage proving duplicates do not consume `maxEdges`.

## Changed Files

- `src/lib/sources/poe2scout.ts`
- `src/lib/strategies/graph/buildExchangeGraph.ts`
- `tests/unit/sources.test.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

No new migration. This checkpoint improves source and route graph normalization before live Postgres persistence is enabled.

## Commands Run

```bash
npm.cmd test -- tests/unit/sources.test.ts tests/unit/strategies.test.ts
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

- Target source and strategy tests passed: 2 files, 25 tests.
- Full test suite passed: 8 files, 75 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `--max-warnings=0`.
- Production build passed and generated all current app and API routes.
- `git diff --check` passed with only existing CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values.

## Data Verification

- `sources validate --format json` reported POE2Scout `ok` with 12 sample items, poe2db `ok` with 1 sample item, poe.ninja `degraded` on current public endpoint 400 responses, reference-only sources degraded, and GGG CX API disabled without credentials.
- `data refresh --dry-run --format json` reported `dryRun: true`, `localCacheWritten: false`, `postgresWritten: false`, 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7521 item history rows, 7521 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T16:00:00.000Z`, and latest snapshot hash `b0cf6855a9bf4c5f0df4225d451d05b2bdad8ca08a38f51b4bbe8115309d0aec`.
- The dry run reported POE2Scout `degraded` with notes for 32 skipped history points and 16 ignored item metadata fields. Current live data did not trigger duplicate directed exchange-edge collapse notes.
- `data audit --remote --local --format json` reported cached local counts: 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7520 item history rows, 7520 daily market stats, 30 raw samples, refreshed at `2026-06-09T12:14:09.255Z`, latest snapshot hour `2026-06-09T12:00:00.000Z`, and latest snapshot hash `09d830e95cb366548884850381e8b3a087b9a36f512569fad2d11499ccc86c03`.
- Remote and local warehouse comparisons remain `not_configured` because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## Strategy Test Result

- Duplicate POE2Scout snapshot pairs now collapse to one forward and one reverse directed exchange edge in source state.
- Duplicate graph edges no longer consume `maxEdges`, so lower-capacity duplicates cannot crowd out unique routes.
- Existing source, strategy, benchmark, scanner, quant, dashboard, browser, backtest, and database tests still passed.

## UI / Browser Verification

No UI rendering code changed. `npm.cmd run build` verified all app routes still compile and generate.

## Known Risks

- This checkpoint proves source normalization, graph behavior, tests, build, and dry-run data shape; it still does not prove live Cloud Postgres persistence.
- Source-level duplicate selection prefers confidence before liquidity capacity; graph-level duplicate selection prefers route capacity before confidence.
- Source deduplication is scoped to the same source, league, realm, captured timestamp, and directed asset pair.
- `poe.ninja` remains degraded with current public endpoint behavior; POE2Scout remains the primary source.
- Cloud/local Postgres verification remains blocked until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.

## Next Checkpoint

Continue Phase 1 by configuring Postgres credentials for real migration and sync validation, or, while credentials remain unavailable, add a route-graph audit that reports duplicate collapse counts and high-impact dropped edges in CLI dry runs.

## Commit Hash

`0b174b2271336ee62d4898f6bb8e31695ea0b2af`

## Git Tag

`phase-1-poe2scout-directed-edge-dedupe`
