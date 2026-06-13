# Checkpoint: phase-1-backtest-run-persistence

## Phase

Phase 1 / Phase 2: Postgres research persistence for short-term backtests.

## Objective

Connect the fixture strategy backtest workflow to the existing Postgres research tables so `npm run cli -- backtest` can optionally persist replay runs and trades into `backtest_runs` and `backtest_trades`.

## Completed Work

- Added `persistBacktestWithClient` for regular fixture strategy backtest results.
- Added `persistBacktestToPostgres` for configured remote or local Postgres targets.
- Stored ordinary strategy backtest runs with a `backtest:` run id prefix to avoid colliding with existing `quant-backtest:` rows.
- Stored replay parameters inside the persisted run payload when provided by the CLI.
- Persisted individual backtest trades into `backtest_trades` with upsert semantics.
- Added `npm run cli -- backtest --persist-postgres` support.
- Kept missing database configuration safe: the CLI reports a skipped persist result instead of failing or exposing secrets.
- Updated CLI usage text to document `--persist-postgres`.
- Added DB and CLI regression tests for the persistence path and skipped no-credential behavior.

## Changed Files

- `docs/checkpoints/phase-1-backtest-run-persistence.md`
- `src/cli/index.ts`
- `src/lib/db/researchStore.ts`
- `tests/unit/cli.test.ts`
- `tests/unit/db.test.ts`

## Database Migrations

None.

The existing `0001_postgres_foundation` migration already creates `backtest_runs` and `backtest_trades`. This checkpoint adds the write path for regular fixture backtest results.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/db.test.ts tests/unit/cli.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent run cli -- backtest --capital-ex 500 --scan-top 20 --min-roi 0.04 --min-liquidity 20 --max-trades 3 --max-trades-per-type 1 --persist-postgres --format markdown
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
git diff --check
```

## Verification Result

- Focused DB/CLI tests passed: 2 files, 52 tests.
- Typecheck passed.
- Lint passed.
- Backtest CLI persistence probe rendered:
  - `# Backtest Parameters`,
  - `# Backtest Summary`,
  - `# Backtest Persist`,
  - `skipped: yes`,
  - `DATABASE_URL is not configured`.
- Full unit suite passed: 22 files, 236 tests.
- Production build passed and generated `/api/backtest` and `/backtest`.
- `git diff --check` passed with only Git line-ending warnings for tracked TypeScript files.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because local cache freshness, remote sync, local sync, and protected cron readiness remain blocked or stale.
  - blocked requirements remain `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and `CRON_SECRET or POE2ARB_REFRESH_SECRET`.
  - bounded Phase 1 unit suite passed: 11 files, 164 tests.

## Data Verification

- No live Postgres rows were written because `DATABASE_URL` is not configured in this environment.
- The DB unit test verifies SQL writes to `backtest_runs` and `backtest_trades` through a `Queryable` test client.
- The CLI probe wrote only the ignored local `data/latest-backtest.json` cache and reported skipped Postgres persistence.
- No tracked cache or fixture files were changed.

## Strategy Test Result

- No strategy generation, ranking, graph search, ROI formula, wear calculation, liquidity filter, or playbook logic changed.
- Backtest replay behavior is unchanged; this checkpoint adds persistence for the existing replay result.
- Existing no-look-ahead backtest coverage and full strategy test coverage still pass.

## UI / Browser Verification

Not applicable for this checkpoint.

The change is a CLI and Postgres persistence enhancement. Production build verification covered the app routes.

## Production Deployment Verification

Pending.

The implementation must be pushed and deployed after this checkpoint is committed. Based on recent deployment attempts, Vercel may remain externally blocked by the connected team fair-use limit.

## Known Risks

- Live Postgres insertion is not verified until `DATABASE_URL` or `POT_LOCAL_DATABASE_URL` is configured.
- Ordinary fixture backtests still use the existing fixture replay data path; this does not add a live historical state selector.
- Production deployment remains dependent on the connected Vercel account accepting a new deploy.
- `phase verify` remains operationally blocked until production and local warehouse credentials plus protected cron secrets are configured.

## Next Checkpoint

Continue closing Phase 1/2 persistence gaps by adding API or report visibility for persisted backtest run evidence, or resolve the external Vercel/Postgres environment blockers.

## Commit Hash

Pending.

## Git Tag

`phase-1-backtest-run-persistence-prod`
