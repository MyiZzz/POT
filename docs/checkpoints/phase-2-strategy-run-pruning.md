# Checkpoint: phase-2-strategy-run-pruning

## Phase

Phase 2: Short-term arbitrage engine upgrade.

## Objective

Make persisted strategy research runs idempotent when the same run is rewritten with a smaller or changed candidate set.

## Completed Work

- Added migration `0002_strategy_run_membership`.
- Added `run_id` membership support for persisted strategy rows.
- Pruned stale strategies for the same strategy scan run before writing the current candidate set.
- Kept edge and playbook cleanup tied to strategy row deletion through existing cascade relationships.
- Exposed `prunedStrategies` in strategy scan persist results and CLI Markdown output.
- Added a stateful unit test that writes a full scan, rewrites the same run with fewer candidates, and proves stale strategies, edges, and playbooks are removed.

## Changed Files

- `src/cli/index.ts`
- `src/lib/db/researchStore.ts`
- `src/lib/db/schema.ts`
- `tests/unit/db.test.ts`

## Database Migrations

Added `0002_strategy_run_membership`.

The migration:

- adds nullable `strategies.run_id`,
- backfills run ids for existing `strategy-scan:*` rows where possible,
- adds `idx_strategies_run_id`.

## Commands Run

```bash
npm.cmd test -- tests/unit/db.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run cli -- db migrate --dry-run --format json
npm.cmd run cli -- db status --format json
npm.cmd run cli -- data audit --remote --local --format json
npm.cmd run cli -- sources validate --format json
npm.cmd run cli -- benchmark strategies --top 120 --format json
npm.cmd run cli -- data refresh --dry-run --format json
npm.cmd run cli -- scan --top 5 --persist-postgres --format json
git diff --check
```

Also ran a changed-diff credential-shape scan. No credential-shaped values were found.

## Verification Result

- `npm.cmd test -- tests/unit/db.test.ts`: passed, 23 tests.
- `npm.cmd run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm.cmd run lint`: passed.
- `npm.cmd test`: passed, 8 files and 62 tests.
- `npm.cmd run build`: passed and generated all current app/API routes.
- `db migrate --dry-run --format json`: passed and listed `0001_postgres_foundation` plus `0002_strategy_run_membership`.
- `db status --format json`: passed. `DATABASE_URL` is not configured, so both migrations are pending for the remote target in this environment.
- `data audit --remote --local --format json`: passed. Local cache has 1079 assets/snapshots, 1400 exchange pairs, 7305 item-history rows, 7305 daily market stats, 30 raw samples, and latest hash `2a0cf0e7531ae7db89158b2c9c99c89e67aa6033dd7506fca5abd52b6afe587c`. Remote and local database targets both reported `not_configured`.
- `sources validate --format json`: passed. POE2Scout and poe2db were ok; poe.ninja remained degraded; reference-only sources remained degraded/disabled as expected.
- `benchmark strategies --top 120 --format json`: passed. Benchmark baseline remained `triangular`; current cached candidates were `recipe_3_to_1=13`, `cross_currency_flip=87`, `triangular=2`, `quadrilateral=0`, `multi_hop=0`.
- `data refresh --dry-run --format json`: passed without writing local cache or Postgres. It returned 1079 assets/snapshots, 1400 exchange pairs, 7479 item-history rows, 7479 daily market stats, 30 raw samples, and latest hash `4c02c38e7fb58d09322e5fd76a63dd6d2fbecf02ec621f99d5deb15ff7f4a958`.
- `scan --top 5 --persist-postgres --format json`: passed and safely skipped persistence with `DATABASE_URL is not configured.`
- `git diff --check`: passed.

## Strategy Test Result

- The new stateful persistence test confirms repeated writes of the same strategy scan run are stable.
- The test proves that rewriting a run with fewer strategies prunes old strategy rows and their associated edges/playbooks.
- Existing strategy family, graph route, benchmark, scanner filter, and lookup tests still pass through the full test suite.

## UI / Browser Verification

`npm.cmd run build` passed. No UI behavior changed in this checkpoint.

Production smoke after deployment should verify:

- `/api/ingestion`
- `/api/strategies?top=50`
- `/scanner`
- `/dashboard`
- `/market`
- `/api/cron/refresh?force=1&persist=required` remains protected without the cron secret.

## Known Risks

- Cloud Postgres remains unverified until `DATABASE_URL` is configured in Vercel and the target database is reachable.
- Existing deployed databases that already applied `0001_postgres_foundation` need `0002_strategy_run_membership` applied before strategy run pruning can use `run_id` directly.
- The migration backfill infers `run_id` from `strategy_id` for `strategy-scan:*` rows. Any manually inserted strategy rows with a different id shape will keep `run_id = NULL` until rewritten by the scanner.

## Next Checkpoint

Configure or connect a real Cloud Postgres target, apply migrations through Vercel/local CLI, run a protected `persist=required` refresh, and prove remote/local latest snapshot hashes match.

## Commit Hash

Implementation commit: `0c86b08608f12e979d37c2f6d539fc5bec1cb9aa`

## Git Tag

`phase-2-strategy-run-pruning`
