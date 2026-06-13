# Phase 4 Checkpoint: Persisted Quant Detail Filters

## Phase

Phase 4 - Long-Term Quant Signals

## Objective

Add stored quant backtest detail filters for returned trade payloads so CLI and API detail artifacts can focus on a family, label, and category without requiring Vercel deployment or warehouse writes.

## Completed Work

- Added `BacktestRunDetailFilters` with:
  - `family`
  - `label`
  - `category`
- Added `filterBacktestRunDetailTrades`.
- Normalized filter values so variants like `trend-momentum`, `trend_momentum`, and `Watch` match stored payload values consistently.
- Applied filters after persisted detail rows are returned.
- Rebuilt `quantSummary` from the filtered returned trades.
- Added filter metadata to `BacktestRunDetailReport`.
- Added filter metadata to Markdown detail reports.
- Wired detail filters into `/api/backtest/history` detail mode:
  - `family`
  - `label`
  - `category`
- Wired detail filters into CLI detail mode:
  - `--family`
  - `--label`
  - `--category`
- Updated CLI usage text.
- Added tests for:
  - pure trade filtering
  - filtered quant summaries
  - API JSON and Markdown filter metadata
  - CLI JSON and Markdown filter metadata

## Changed Files

- `src/lib/reports/backtestHistory.ts`
- `src/lib/reports/markdown.ts`
- `src/app/api/backtest/history/route.ts`
- `src/cli/index.ts`
- `tests/unit/backtestReports.test.ts`
- `tests/unit/backtestApi.test.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-4-persisted-quant-detail-filters.md`

## Database Migrations

None.

This checkpoint filters already-returned persisted detail rows in the report layer. It does not alter warehouse schema, SQL, migrations, ingestion, or stored rows.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/backtestReports.test.ts
npm.cmd --silent test -- tests/unit/backtestApi.test.ts
npm.cmd --silent test -- tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd --silent test -- tests/unit/backtestReports.test.ts tests/unit/backtestApi.test.ts tests/unit/cli.test.ts
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- report backtests --run-id quant-backtest:local-smoke --detail --trade-limit 3 --family trend-momentum --label Watch --category runes --local --format markdown
npm.cmd exec -- tsx -e "<api route detail smoke with async IIFE>"
```

## Verification Result

- Focused report test passed:
  - 1 file
  - 4 tests
- Focused API test passed:
  - 1 file
  - 4 tests
- Focused CLI test passed:
  - 1 file
  - 17 tests
- TypeScript passed:
  - `next typegen`
  - `tsc --noEmit`
- Combined affected tests passed:
  - 3 files
  - 25 tests
- Full unit suite passed:
  - 30 files
  - 280 tests
- Lint passed:
  - `eslint . --max-warnings=0`
- Production build passed:
  - Next.js compiled successfully
  - route generation completed
- `phase verify --include-unit-tests` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials
  - passed: 15
  - warnings: 0
  - blocked: 3
  - dry-run assets: 1134
  - dry-run market snapshots: 1134
  - dry-run exchange pairs: 3544
  - raw samples: 29
  - bounded phase unit suite: 11 files, 174 tests

## CLI / API Verification

CLI detail smoke passed without credentials:

```text
npm.cmd run cli -- report backtests --run-id quant-backtest:local-smoke --detail --trade-limit 3 --family trend-momentum --label Watch --category runes --local --format markdown
```

Observed checks:

- Backtest Run Detail title rendered.
- Family filter rendered as `trend_momentum`.
- Label filter rendered as `watch`.
- Category filter rendered as `runes`.
- Local missing-credential reason rendered.
- Output did not contain `postgres://`.
- Output did not contain `password`.

API route detail smoke passed without credentials after rerunning with an async IIFE:

```text
GET https://pot.test/api/backtest/history?includeTrades=true&target=local&runId=quant-backtest%3Asmoke&family=trend-momentum&label=Watch&category=runes
```

Observed checks:

- HTTP status was 200.
- Family filter returned as `trend_momentum`.
- Label filter returned as `watch`.
- Category filter returned as `runes`.
- Local missing-credential reason returned.
- JSON did not contain `postgres://`.
- JSON did not contain `password`.

An initial inline smoke command failed because the `tsx -e` snippet used top-level await with CommonJS output. The same route check passed after wrapping the code in an async IIFE.

## UI / Browser Verification

Not run for this checkpoint.

No page or component was changed; `next build` verified route compilation.

## Data Verification

- No production deployment was attempted.
- No Vercel command was run.
- No git push was run.
- No Postgres write was attempted.
- No local cache write was required by this checkpoint.

## Strategy Test Result

No strategy algorithm changed.

This checkpoint filters stored quant backtest detail evidence after the relevant rows have already been read.

## Production Deployment Verification

Not run.

The user explicitly asked to continue locally and defer Vercel reconnection.

## Known Risks

- Filtering is applied after the bounded persisted detail query. If `tradeLimit` is too small, matching trades beyond the returned window are not included.
- Real non-empty filtered detail artifacts still require a configured `DATABASE_URL` or `POT_LOCAL_DATABASE_URL`.
- Older persisted trades without matching payload fields are excluded when filters are active.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Production remains behind local work until Vercel is resumed.

## Next Checkpoint

Continue local Phase 4 by adding UI links for filtered stored-run detail artifacts or by expanding stored quant detail exports with CSV if needed. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`2361d4bec45802a58ed131ea7bee36717a0e4942`

## Git Tag

`phase-4-persisted-quant-detail-filters-local`
