# Checkpoint: phase-1-research-overview-counts

## Phase

Phase 1: Postgres research warehouse observability.

## Objective

Expose research table row counts in database and ingestion status reports so strategy scans, quant signals, and backtest persistence are visible after they write to Postgres.

## Completed Work

- Extended `DatabaseOverview` with research table counts:
  - `strategyRunRows`
  - `strategyRows`
  - `quantSignalRunRows`
  - `quantSignalRows`
  - `backtestRunRows`
  - `backtestTradeRows`
- Updated `readDatabaseOverview` to count `strategy_runs`, `strategies`, `quant_signal_runs`, `quant_signals`, `backtest_runs`, and `backtest_trades`.
- Added a `Research Overview` section to `db status` Markdown when a database overview is available.
- Added research row counts to shared ingestion status warehouse Markdown.
- Updated dashboard, ingestion API, ingestion status, and DB tests to include the expanded overview shape.

## Changed Files

- `docs/checkpoints/phase-1-research-overview-counts.md`
- `src/cli/index.ts`
- `src/lib/db/migrations.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/dashboard.test.ts`
- `tests/unit/db.test.ts`
- `tests/unit/ingestionApi.test.ts`
- `tests/unit/ingestionStatus.test.ts`

## Database Migrations

None.

This checkpoint only reads row counts from tables already created by existing migrations.

## Commands Run

```bash
npm.cmd --silent run typecheck
npm.cmd --silent test -- tests/unit/db.test.ts tests/unit/ingestionStatus.test.ts tests/unit/ingestionApi.test.ts tests/unit/dashboard.test.ts
npm.cmd --silent run lint
npm.cmd --silent run cli -- db status --format markdown
npm.cmd --silent run cli -- ingestion status --format markdown
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
git diff --check
```

## Verification Result

- Focused DB/ingestion/dashboard tests passed: 4 files, 54 tests.
- Typecheck passed.
- Lint passed.
- `db status --format markdown` remained safe without credentials and did not expose a database URL.
- `ingestion status --format markdown` rendered the existing local cache and warehouse readiness sections without exposing secrets.
- Full unit suite passed: 22 files, 236 tests.
- Production build passed.
- `git diff --check` passed with only Git line-ending warnings for tracked TypeScript files.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because local cache freshness, remote sync, local sync, and protected cron readiness remain blocked or stale.
  - blocked requirements remain `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and `CRON_SECRET or POE2ARB_REFRESH_SECRET`.
  - bounded Phase 1 unit suite passed: 11 files, 164 tests.

## Data Verification

- No live Postgres rows were written.
- No tracked cache or fixture files were changed.
- Research row count SQL is verified through the `WarehouseOverviewClient` unit test.
- Ingestion status Markdown now has fixture coverage for strategy, quant signal, and backtest row counts.

## Strategy Test Result

- No strategy generation, ranking, graph search, backtest replay, ROI formula, wear calculation, liquidity filter, or playbook logic changed.
- This checkpoint only improves research warehouse observability.

## UI / Browser Verification

Not applicable for this checkpoint.

The change is database/report observability. Production build verification covered the app routes.

## Production Deployment Verification

Pending.

The implementation must be pushed and deployed after this checkpoint is committed. Based on recent deployment attempts, Vercel may remain externally blocked by the connected team fair-use limit.

## Known Risks

- Research row counts are visible only when a configured Postgres target is reachable and the schema is complete.
- Production deployment remains dependent on the connected Vercel account accepting a new deploy.
- `phase verify` remains operationally blocked until production and local warehouse credentials plus protected cron secrets are configured.

## Next Checkpoint

Continue closing Phase 1/2 research-workspace gaps by exposing persisted backtest run evidence through API/report routes, or resolve the external Vercel/Postgres environment blockers.

## Commit Hash

Pending.

## Git Tag

`phase-1-research-overview-counts-prod`
