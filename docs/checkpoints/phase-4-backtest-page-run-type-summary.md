# Phase 4 Checkpoint: Backtest Page Run Type Summary

## Phase

Phase 4 - Long-Term Quant Signals

## Objective

Add a compact persisted-run drilldown summary to `/backtest` so the warehouse evidence section reads more like a research terminal and less like a flat artifact list.

## Completed Work

- Added a local-only derived run type summary for persisted backtest rows.
- Grouped stored runs by:
  - `quant-backtest` as signal replay
  - `backtest` as strategy replay
- Added summary columns for each group:
  - run count
  - stored trade count
  - latest generated timestamp
  - weighted win rate
  - best net ROI
  - max drawdown
- Kept the summary derived entirely from `backtestHistory.runs`.
- Preserved existing warehouse target controls, run type filters, JSON/Markdown/CSV artifact links, and empty state behavior.

## Changed Files

- `src/app/backtest/page.tsx`
- `tests/unit/backtestPage.test.ts`
- `docs/checkpoints/phase-4-backtest-page-run-type-summary.md`

## Database Migrations

None.

This checkpoint only adds page-level aggregation from already-loaded persisted run summaries. It does not alter schema, SQL, ingestion, report payloads, or stored rows.

## Commands Run

```bash
git diff --check
npm.cmd --silent test -- tests/unit/backtestPage.test.ts
npm.cmd run typecheck
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify --include-unit-tests
```

Local production page smoke:

```text
GET http://127.0.0.1:49316/backtest?target=local&runType=quant-backtest&family=trend_momentum&label=watch&category=runes
```

## Verification Result

- Diff check passed.
- Focused page test passed:
  - 1 file
  - 7 tests
- TypeScript passed:
  - `next typegen`
  - `tsc --noEmit`
- Full unit suite passed:
  - 30 files
  - 286 tests
- Lint passed:
  - `eslint . --max-warnings=0`
- Production build passed:
  - Next.js compiled successfully
  - route generation completed
- `phase verify --include-unit-tests` completed read-only verification:
  - overall report `ok: no`
  - passed: 14
  - warnings: 1
  - blocked: 3
  - warning: local cache exceeded the 60 minute freshness target by 18 minutes
  - blocked: remote sync not configured because `DATABASE_URL` is missing
  - blocked: local sync not configured because `POT_LOCAL_DATABASE_URL` is missing
  - blocked: protected hourly cron missing refresh secret and `DATABASE_URL`
  - bounded phase unit suite: 11 files, 175 tests

## UI / Browser Verification

Local production page smoke returned HTTP 200 for:

```text
http://127.0.0.1:49316/backtest?target=local&runType=quant-backtest&family=trend_momentum&label=watch&category=runes
```

Observed checks:

- Warehouse evidence section rendered.
- CSV history export link rendered with the selected local target and quant run type.
- Empty persisted-run state rendered when no local warehouse URL was configured.
- HTML did not contain `postgres://`.
- HTML did not contain `password`.

The temporary local production server was stopped after verification. A follow-up port check confirmed no listener remained on `49316`.

## Data Verification

- No production deployment was attempted.
- No Vercel command was run.
- No git push was run.
- No Postgres write was attempted.
- No local cache write was required by this checkpoint.

## Strategy Test Result

No strategy algorithm changed.

This checkpoint only adds a UI aggregation over stored backtest run summaries.

## Production Deployment Verification

Not run.

The user explicitly asked to continue locally and defer Vercel reconnection.

## Known Risks

- Real persisted run type summary rows require a configured warehouse with stored runs.
- Weighted win rate depends on stored run `tradeCount` and `winRate`; runs without trades are excluded from the weighted calculation.
- Production remains behind local work until Vercel deployment is resumed.

## Next Checkpoint

Continue local Phase 4 by adding real-warehouse validation for persisted artifacts once a local warehouse URL is available, or improve the dashboard-level quant/backtest summary using the same local-only checkpoint workflow. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`88654e1835924b3c7255962f251674ba6305f178`

## Git Tag

`phase-4-backtest-page-run-type-summary-local`
