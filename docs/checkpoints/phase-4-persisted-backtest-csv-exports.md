# Phase 4 Checkpoint: Persisted Backtest CSV Exports

## Phase

Phase 4 - Long-Term Quant Signals

## Objective

Add local CSV export support for persisted backtest history and run-detail reports so stored quant backtest evidence can be reviewed outside JSON/Markdown flows.

## Completed Work

- Added `backtestRunHistoryCsv` for persisted backtest run lists.
- Added `backtestRunDetailCsv` for persisted backtest run detail rows.
- Included report metadata in each CSV row:
  - generation time
  - warehouse target
  - configured/skipped/found flags
  - skip reason
  - run filters
- Included quant detail payload fields in detail CSV rows:
  - family
  - label
  - category
  - outcome
  - direction-adjusted return
  - liquidity impact proxy
- Preserved ops-safe skipped output when the warehouse is not configured by emitting one metadata row instead of an empty file.
- Wired `format=csv` into `/api/backtest/history` for history and detail attachments.
- Wired `--format csv` into `npm run cli -- report backtests` for history and detail reports.
- Updated CLI usage text to document persisted backtest CSV output.

## Changed Files

- `src/lib/reports/csv.ts`
- `src/app/api/backtest/history/route.ts`
- `src/cli/index.ts`
- `tests/unit/backtestReports.test.ts`
- `tests/unit/backtestApi.test.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-4-persisted-backtest-csv-exports.md`

## Database Migrations

None.

This checkpoint only serializes existing persisted report shapes. It does not change schema, SQL queries, ingestion, storage, or stored rows.

## Commands Run

```bash
git diff --check
npm.cmd --silent test -- tests/unit/backtestReports.test.ts tests/unit/backtestApi.test.ts tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- report backtests --run-id quant-backtest:xyz789 --detail --trade-limit 3 --family relative_strength --category currency --local --format csv
npm.cmd run cli -- phase verify --include-unit-tests
```

## Verification Result

- Diff check passed.
- Focused unit tests passed:
  - 3 files
  - 30 tests
- TypeScript passed:
  - `next typegen`
  - `tsc --noEmit`
- Full unit suite passed:
  - 30 files
  - 285 tests
- Lint passed:
  - `eslint . --max-warnings=0`
- Production build passed:
  - Next.js compiled successfully
  - route generation completed
- CLI CSV smoke passed:
  - emitted persisted detail CSV header
  - emitted `POT_LOCAL_DATABASE_URL is not configured.`
  - preserved `relative_strength` and `currency` filters
  - did not emit `postgres://`
  - did not emit `password`
- `phase verify --include-unit-tests` completed read-only verification:
  - overall report `ok: no`
  - passed: 14
  - warnings: 1
  - blocked: 3
  - warning: local cache exceeded the 60 minute freshness target by 2 minutes
  - blocked: remote sync not configured because `DATABASE_URL` is missing
  - blocked: local sync not configured because `POT_LOCAL_DATABASE_URL` is missing
  - blocked: protected hourly cron missing refresh secret and `DATABASE_URL`
  - bounded phase unit suite: 11 files, 175 tests

## API Verification

Unit coverage confirms:

- `format=csv` history responses return:
  - `content-type: text/csv; charset=utf-8`
  - `content-disposition: attachment; filename="backtest-run-history.csv"`
- `format=csv&includeTrades=1` detail responses return:
  - `content-type: text/csv; charset=utf-8`
  - `content-disposition: attachment; filename="backtest-run-detail.csv"`
- skipped CSV responses stay credential-safe when warehouse URLs are not configured.

## Data Verification

- No production deployment was attempted.
- No Vercel command was run.
- No git push was run.
- No Postgres write was attempted.
- No local cache write was required by this checkpoint.

## Strategy Test Result

No strategy algorithm changed.

This checkpoint only adds CSV serialization and export routing for existing persisted backtest reports.

## Production Deployment Verification

Not run.

The user explicitly asked to continue locally and defer Vercel reconnection.

## Known Risks

- Real persisted CSV rows require a configured local or remote warehouse.
- Detail filtering is still applied after the bounded persisted detail query, so `tradeLimit` can limit matching filtered rows.
- CSV schema is explicit and stable for this checkpoint, but future report fields will need deliberate column additions.
- Production remains behind local work until Vercel deployment is resumed.

## Next Checkpoint

Continue local Phase 4 by adding a compact artifact drilldown affordance, or validate the CSV exports against real warehouse rows once a local warehouse URL is available. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`d269e9ab68703eaa2e093bfb73479e9880ca4086`

## Git Tag

`phase-4-persisted-backtest-csv-exports-local`
