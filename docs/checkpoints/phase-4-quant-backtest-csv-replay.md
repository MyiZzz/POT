# Checkpoint: phase-4-quant-backtest-csv-replay

## Phase

Phase 4: Quant Signals and Research Labels

## Objective

Make quant backtest CSV exports replayable enough for research review by preserving the trade fields needed to trace signal direction, horizon, prices, and score at evaluation time.

## Completed Work

- Added `asset_key` to quant backtest CSV output so rows can be joined back to market detail and signal exports.
- Added `direction` so reviewers can distinguish up, down, and exploratory signal evaluation.
- Added `horizon_hours`, `open_price_ex`, and `close_price_ex` so each backtest row carries the price window used for return calculation.
- Added `score` and `confidence` so exported backtest rows preserve the original signal strength and confidence.
- Extended quant report tests to require these replay fields in backtest CSV output.

## Changed Files

- `src/lib/reports/quantCsv.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

No new migration. This checkpoint changes report/export serialization only.

## Commands Run

```bash
npm.cmd test -- tests/unit/quantSignals.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd --silent run cli -- quant backtest --top 10 --horizon-hours 1 --format csv
npm.cmd --silent run cli -- data audit --remote --local --format json
git diff --check
git diff -U0 | Select-String -Pattern 'DATABASE_URL|POT_LOCAL_DATABASE_URL|CRON_SECRET|VERCEL|TOKEN|SECRET|PASSWORD|PRIVATE KEY|BEGIN RSA|BEGIN OPENSSH' -CaseSensitive
npm.cmd run build
```

## Verification Result

- Target quant signal test passed: 1 file, 10 tests.
- Full test suite passed: 8 files, 63 tests.
- Typecheck passed.
- Lint passed with `--max-warnings=0`.
- Production build passed with all current app and API routes generated.
- `git diff --check` passed.
- Changed-diff credential scan found no credential-shaped values.

## CLI / Report Verification

- `quant backtest --top 10 --horizon-hours 1 --format csv` printed the new header: `signal_id,asset_key,asset_name,category,family,label,direction,opened_at,closed_at,horizon_hours,open_price_ex,close_price_ex,realized_return,direction_adjusted_return,score,confidence,outcome,liquidity_impact_proxy,reason`.
- The CSV rows preserved up/down/exploratory direction, the T to T+1 close window, open and close prices in Exalted, signal score, and confidence.

## Data Verification

- `data audit --remote --local --format json` reported local cache counts: 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7519 item history rows, 7519 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T08:00:00.000Z`.
- Source statuses remained `poe2scout: ok`, `poe_ninja: degraded`, `poe2db: ok`.
- Remote and local warehouse comparisons remain `not_configured` because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## Strategy Test Result

No strategy algorithm changed in this checkpoint. Existing full test suite and build still passed.

## UI / Browser Verification

No UI files changed. `npm.cmd run build` verified all app routes still compile and generate.

## Known Risks

- This does not persist quant backtest runs into Postgres; storage remains blocked on database credentials.
- CSV consumers may need to update column mappings because the backtest export now includes additional columns.
- Live cloud Postgres verification remains blocked until `DATABASE_URL` is configured.
- `poe.ninja` remains degraded with current public endpoint behavior; POE2Scout remains the primary source.

## Next Checkpoint

Continue improving report and CLI traceability for research workflows, or return to Phase 1 cloud Postgres validation once credentials are available.

## Commit Hash

`c59093bd9c26cda184b2dc3d8f88b2305be93fe3`

## Git Tag

`phase-4-quant-backtest-csv-replay`
