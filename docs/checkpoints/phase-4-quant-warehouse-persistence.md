# Checkpoint: phase-4-quant-warehouse-persistence

## Phase

Phase 4: Long-term quant signal engine.

## Objective

Persist quant signal runs and quant backtest runs into the existing Postgres research warehouse tables when `DATABASE_URL` is configured.

## Completed Work

- Added `researchStore` Postgres persistence helpers for quant signal reports and quant backtest reports.
- Upserts `quant_signal_runs` and `quant_signals` with deterministic per-run signal ids.
- Upserts `backtest_runs` and `backtest_trades` for quant replay results.
- Ensures referenced quant signal assets and aliases exist before inserting quant signal rows.
- Added `--persist-postgres` support to `quant scan` and `quant backtest`.
- Preserved safe no-credential behavior: when `DATABASE_URL` is missing, the CLI reports `persistResult.skipped=true` and does not attempt a database write.
- Updated README CLI documentation.
- Added unit coverage for quant signal and quant backtest warehouse writes through a fake `Queryable` client.

## Changed Files

- `README.md`
- `src/cli/index.ts`
- `src/lib/db/index.ts`
- `src/lib/db/researchStore.ts`
- `tests/unit/db.test.ts`

## Database Migrations

None. This checkpoint uses the existing `quant_signal_runs`, `quant_signals`, `backtest_runs`, and `backtest_trades` tables from the Phase 1 warehouse migration.

## Commands Run

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run cli -- quant scan --top 8 --persist-postgres --format json
npm run cli -- quant backtest --top 8 --persist-postgres --format json
npm run cli -- data audit --remote --format json
npm run cli -- sources validate --format json
git diff --check
```

Also ran a changed-file sensitive-word scan. No actual credential values were found.

## Verification Result

- `npm run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm run lint`: passed.
- `npm test`: passed, 7 files and 36 tests.
- `npm run build`: passed and generated all current app/API routes.
- `quant scan --top 8 --persist-postgres --format json`: passed and returned `persistResult.skipped=true` because `DATABASE_URL` is absent.
- `quant backtest --top 8 --persist-postgres --format json`: passed and returned `persistResult.skipped=true` because `DATABASE_URL` is absent.
- `data audit --remote --format json`: passed and reported `remoteComparison.status = not_configured`.
- `sources validate --format json`: passed; POE2Scout and poe2db returned ok, poe.ninja remained degraded with HTTP 400 validation errors, reference-only sources remained degraded/disabled as expected.
- `git diff --check`: passed.

## Strategy Test Result

Existing strategy, market, quant, backtest, and database tests passed as part of the full suite. New tests verify SQL writes for quant signal and quant backtest research runs.

## UI / Browser Verification

`npm run build` passed. This checkpoint changes CLI and DB library behavior only; production smoke verification should confirm the deployed app remains healthy.

## Known Risks

- Cloud Postgres remains unverified because `DATABASE_URL` is not configured.
- `--persist-postgres` writes were tested through a fake `Queryable` client, not a live warehouse.
- Quant backtest persistence uses the generic `backtest_runs` and `backtest_trades` schema, storing full quant trade payloads in JSON.
- The current `quant_signals.signal_id` primary key stores per-run ids by prefixing the report run id to the signal id.

## Next Checkpoint

Once Cloud Postgres credentials are configured, run migrations and verify `quant scan --persist-postgres` plus `quant backtest --persist-postgres` against the live warehouse.

## Commit Hash

Implementation commit: `96ac2189f2692fc978199abed858dd618ad66482`

## Git Tag

`phase-4-quant-warehouse-persistence`
