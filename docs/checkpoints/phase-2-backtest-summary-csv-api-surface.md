# Checkpoint: Phase 2 Backtest Summary CSV API Surface

- checkpoint name: phase-2-backtest-summary-csv-api-surface
- phase: Phase 2 - Short-Term Arbitrage Engine
- created at: 2026-06-22T06:16:03+08:00
- implementation commit: c0ed15b10f804c38bd7f595247a8168aa7916833
- git tag: phase-2-backtest-summary-csv-api-surface

## Objective

Keep replay evidence exportable from the read-only backtest API by adding CSV parity and making the CSV surface an explicit verifier and smoke-test requirement.

## Completed Work

- Added `backtestReplayCsv` for replay summaries, by-type metrics, failure reasons, and trade-level rows.
- Extended `/api/backtest` to accept `format=csv` and return `text/csv` with `backtest-summary.csv`.
- Updated Phase 1 API surface requirements so strategy detail and backtest summaries explicitly require JSON, Markdown, and CSV.
- Extended production smoke probes to check `/api/backtest?format=csv` and `/api/strategies/{id}?format=csv`.
- Added unit coverage for backtest CSV output, smoke probe CSV coverage, and missing CSV format verifier actions.

## Changed Files

- `src/app/api/backtest/route.ts`
- `src/lib/ingestion/phase1Verification.ts`
- `src/lib/ingestion/productionSmoke.ts`
- `src/lib/reports/csv.ts`
- `tests/unit/backtest.test.ts`
- `tests/unit/phaseVerification.test.ts`
- `tests/unit/productionSmoke.test.ts`
- `docs/checkpoints/phase-2-backtest-summary-csv-api-surface.md`

## Database Migrations

- None.

## Commands Run

```powershell
npm.cmd --silent test -- tests/unit/backtest.test.ts tests/unit/productionSmoke.test.ts tests/unit/phaseVerification.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
git diff --check
Select-String -Path 'src\lib\reports\csv.ts','src\app\api\backtest\route.ts','src\lib\ingestion\phase1Verification.ts','src\lib\ingestion\productionSmoke.ts','tests\unit\backtest.test.ts','tests\unit\productionSmoke.test.ts','tests\unit\phaseVerification.test.ts' -Pattern 'api[_-]?key|password|token|DATABASE_URL=|CRON_SECRET=|REFRESH_URL=|POE2ARB|secret=' -CaseSensitive:$false
npm.cmd --silent run cli -- phase verify --include-unit-tests --format json --retry-count 0 --concurrency 2 --timeout-ms 10000
```

## Verification Result

- Targeted tests passed: 3 files, 54 tests.
- Typecheck passed.
- Lint passed.
- Full test suite passed: 32 files, 363 tests.
- Production build passed.
- Diff check passed; only existing LF-to-CRLF Git warnings were emitted.
- Sensitive scan found no secrets in changed files; matches were limited to the CSV redaction regex, config guidance text, and environment-variable save/restore test code.
- Phase verifier remained `ok=false` with 26 passing checks, 1 warning, and 3 blocked checks.

## API Surface Result

The verifier now reports these read-only output contracts as required and detected:

- Strategy detail: `json`, `markdown`, `csv`.
- Backtest summaries: `json`, `markdown`, `csv`.

The CSV replay export includes:

- `summary` row for portfolio-level replay metrics.
- `by_type` rows for strategy-family replay metrics.
- `failure_reason` rows for rejected replay candidates.
- `trade` rows for trade-level replay evidence.
- A manual boundary column stating the report is research-only and does not execute trades, clicks, orders, or game input.

## Known Risks

- The CSV export is report/API only and does not alter replay selection, strategy ranking, persistence, or execution rules.
- Vercel production remains externally disabled with no new deployment observed before this checkpoint.
- Phase 1 remote/local sync and protected cron readiness still require configured database URLs and production cron secrets.

## Next Checkpoint

- Continue API/report parity work or persisted benchmark-history evidence while avoiding production database writes and direct production deploy commands.
