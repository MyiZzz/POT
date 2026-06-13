# Phase 4 Checkpoint: Persisted Quant Detail Summary

## Phase

Phase 4 - Long-Term Quant Signals

## Objective

Expand persisted quant backtest detail reporting so stored run detail artifacts summarize returned trade payloads by family, label, and category without requiring Vercel deployment or warehouse writes.

## Completed Work

- Added `BacktestRunQuantDetailSummary` to persisted backtest detail reports.
- Added `BacktestRunQuantDetailGroup` rows with:
  - group
  - count
  - win rate
  - average return
  - median return
  - false-positive proxy
  - liquidity impact proxy
- Added `summarizePersistedQuantBacktestDetail`.
- Derived summaries only for persisted runs with `runType: quant-backtest`.
- Parsed quant detail evidence from returned trade payloads:
  - `family`
  - `label`
  - `category`
  - `directionAdjustedReturn`
  - `liquidityImpactProxy`
  - `outcome`
- Preserved a fallback to stored `netRoi` when a payload lacks `directionAdjustedReturn`.
- Added Markdown sections for quant detail reports:
  - By Family
  - By Label
  - By Category
- Kept regular persisted backtest detail reports unchanged.
- Added focused unit tests for aggregation and Markdown rendering.

## Changed Files

- `src/lib/reports/backtestHistory.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/backtestReports.test.ts`
- `docs/checkpoints/phase-4-persisted-quant-detail-summary.md`

## Database Migrations

None.

This checkpoint only summarizes already-returned persisted detail payloads. It does not alter warehouse schema, SQL, migrations, ingestion, or stored rows.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/backtestReports.test.ts
npm.cmd run typecheck
npm.cmd --silent test -- tests/unit/backtestApi.test.ts
npm.cmd --silent test -- tests/unit/cli.test.ts
npm.cmd --silent test -- tests/unit/db.test.ts
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- report backtests --run-id quant-backtest:local-smoke --detail --trade-limit 3 --local --format markdown
```

## Verification Result

- Focused report test passed:
  - 1 file
  - 3 tests
- TypeScript passed:
  - `next typegen`
  - `tsc --noEmit`
- Affected tests passed:
  - `backtestApi`: 4 tests
  - `cli`: 17 tests
  - `db`: 43 tests
- Full unit suite passed:
  - 30 files
  - 278 tests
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

Local CLI detail smoke passed without credentials:

```text
npm.cmd run cli -- report backtests --run-id quant-backtest:local-smoke --detail --trade-limit 3 --local --format markdown
```

Observed checks:

- Backtest Run Detail title rendered.
- Local target rendered.
- Missing local database reason rendered.
- Requested run id rendered.
- Output did not contain `postgres://`.
- Output did not contain `password`.

Non-empty `quantSummary` artifacts require a configured warehouse returning persisted quant trade payloads. The pure report-level aggregation is covered by unit tests with representative quant payloads.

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

This checkpoint summarizes stored quant backtest evidence after a run has already been persisted.

## Production Deployment Verification

Not run.

The user explicitly asked to continue locally and defer Vercel reconnection.

## Known Risks

- Real non-empty quant detail summaries still require a configured `DATABASE_URL` or `POT_LOCAL_DATABASE_URL`.
- Summary completeness is bounded by `tradeLimit`; if detail trades are truncated, summary rows describe only the returned trade payloads.
- Older persisted quant trades without family, label, category, or return fields are skipped from `quantSummary`.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Production remains behind local work until Vercel is resumed.

## Next Checkpoint

Continue local Phase 4 by surfacing persisted quant detail summaries on `/backtest` run artifacts when warehouse evidence is available, or by expanding CLI/API report filters for stored quant backtest details. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`996aa14c632ec95f2ec5deaf683462852145183b`

## Git Tag

`phase-4-persisted-quant-detail-summary-local`
