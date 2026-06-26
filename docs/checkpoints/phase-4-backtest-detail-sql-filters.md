# Phase 4 Backtest Detail SQL Filters

- checkpoint name: phase-4-backtest-detail-sql-filters
- phase: Phase 4 - Long-Term Quant Signals
- objective: Apply persisted backtest detail filters in the warehouse query before trade limiting.
- commit hash: c1e9a17ab8bab6e9f97c7736e7270337391c2440
- git tag: phase-4-backtest-detail-sql-filters

## Completed Work

- Added optional family, label, and category filters to `readBacktestRunDetailWithClient`.
- Normalized persisted detail filters the same way report exports normalize filter values.
- Pushed persisted quant detail filtering into the `backtest_trades` SQL query before `LIMIT`.
- Kept report-level filtering as a defensive final pass for existing callers and exports.
- Preserved the existing `BacktestRunDetailFilters` import path by re-exporting the type from `backtestHistory`.

## Changed Files

- `src/lib/db/researchStore.ts`
- `src/lib/reports/backtestHistory.ts`
- `tests/unit/db.test.ts`

## Database Migrations

- None. The change uses existing `backtest_trades.payload` JSON fields.

## Commands Run

```bash
npm.cmd test -- tests/unit/db.test.ts -t "persisted backtest run detail"
npm.cmd test -- tests/unit/db.test.ts -t "pushes persisted quant backtest detail filters"
npm.cmd test -- tests/unit/db.test.ts tests/unit/backtestReports.test.ts tests/unit/backtestApi.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
npm.cmd test
git diff --check
git diff -- src/lib/db/researchStore.ts src/lib/reports/backtestHistory.ts tests/unit/db.test.ts | Select-String -Pattern "VERCEL_TOKEN|DATABASE_URL|POT_LOCAL_DATABASE_URL|password|secret|api[_-]?key|token|postgres://" -CaseSensitive:$false
```

## Verification Result

- Focused persisted backtest detail test: 1 file passed, 1 test passed.
- Focused SQL filter test: 1 file passed, 1 test passed.
- Affected DB/report/API tests: 3 files passed, 67 tests passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Production build: passed.
- Full test suite: 37 files passed, 515 tests passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan on code diff: no matches.

## Strategy Test Result

- Not a short-term strategy math change.
- Persisted quant backtest detail reports now limit after matching family, label, and category filters, so filtered summaries and exports are not starved by unrelated trades.

## UI/Browser Verification

- Not required for this DB/report-layer filtering change.

## Known Risks

- Filter comparisons use normalized text from JSON payload fields; if future persisted payloads move these values into typed columns, the query should switch to those columns.
- Vercel deployment work remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; likely candidates are remaining report/detail consistency checks or local Phase 1 verification blockers that do not require external credentials.
