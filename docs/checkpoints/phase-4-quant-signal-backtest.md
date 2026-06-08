# Checkpoint: phase-4-quant-signal-backtest

## Phase

Phase 4: Long-term quant signal engine.

## Objective

Add no-look-ahead replay for quant signals so POT can evaluate signal labels at T against later prices and begin reporting historical signal behavior.

## Completed Work

- Added cache-derived quant backtest state generation that truncates each snapshot history to data available at or before T.
- Added quant signal replay that evaluates signals against T+N prices without using future data for ranking.
- Added win rate, average return, median return, max drawdown, turnover, liquidity impact proxy, false-positive proxy, and by-category / by-family / by-label performance.
- Added `GET /api/quant/backtest`.
- Added `npm run cli -- quant backtest --top 80 --horizon-hours 1 --format markdown|json|csv`.
- Extended `/quant` with historical replay KPIs, an equity curve, and family-level outcome table.
- Added Markdown and CSV renderers for quant backtests.
- Added unit tests for no-future history truncation, horizon timing, performance metrics, grouping, and report rendering.
- Updated README, architecture, and backtesting docs.

## Changed Files

- `README.md`
- `docs/architecture.md`
- `docs/backtesting.md`
- `src/app/api/quant/backtest/route.ts`
- `src/app/quant/page.tsx`
- `src/cli/index.ts`
- `src/lib/quant/backtest.ts`
- `src/lib/quant/signals.ts`
- `src/lib/reports/markdown.ts`
- `src/lib/reports/quantCsv.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

None.

## Commands Run

```bash
npm run typecheck
npm run lint
npm test -- tests/unit/quantSignals.test.ts
npm test
npm run build
npm run cli -- quant backtest --top 12 --format markdown
npm run cli -- quant backtest --top 12 --horizon-hours 2 --format json
npm run cli -- quant backtest --top 5 --format csv
git diff --check
```

Also ran a changed-file sensitive-word scan. Matches were existing documented placeholder names such as `DATABASE_URL` / `POE2ARB_REFRESH_SECRET` and a local variable named `token`; no actual secret values were found.

## Verification Result

- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm test -- tests/unit/quantSignals.test.ts`: passed, 1 file and 8 tests.
- `npm test`: passed, 7 files and 31 tests.
- `npm run build`: passed and generated `/api/quant/backtest`.
- `quant backtest --top 12 --format markdown`: passed and returned win rate, returns, drawdown, turnover, liquidity impact, false-positive proxy, by-family, and by-category sections.
- `quant backtest --top 12 --horizon-hours 2 --format json`: passed.
- `quant backtest --top 5 --format csv`: passed.
- `git diff --check`: passed.

## Strategy Test Result

Existing strategy and backtest tests passed as part of the full suite. This checkpoint does not change short-term strategy ranking.

## UI / Browser Verification

`npm run build` passed for `/quant` with the historical replay section and `/api/quant/backtest`. Production smoke verification should be run after deployment.

## Known Risks

- Replay is cache-backed until Cloud Postgres history is configured.
- This is not yet persisted to `quant_signal_runs` or `quant_signals`.
- The current replay uses sampled cache timestamps, so a requested horizon is evaluated at the first available sample at or after T+N.
- Score calibration still depends on the available cache history and should be revisited with season-level Postgres data.
- Cloud Postgres remains unverified until `DATABASE_URL` is configured in local and Vercel environments.

## Next Checkpoint

Persist quant signal runs and signal outcomes to Postgres once `DATABASE_URL` is available, then add dashboard-level historical signal behavior from the warehouse.

## Commit Hash

Implementation commit: `8f38682e2eb068ff9e4e2629262450e1fadf9582`

## Git Tag

`phase-4-quant-signal-backtest`
