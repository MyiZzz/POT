# Phase 4 Checkpoint: Backtest Page CSV Artifacts

## Phase

Phase 4 - Long-Term Quant Signals

## Objective

Expose the persisted backtest CSV exports from the `/backtest` research UI so local warehouse evidence can be opened as JSON, Markdown, or CSV without leaving the page.

## Completed Work

- Added a CSV history export link beside the existing Markdown export in the warehouse evidence panel.
- Replaced separate JSON and Markdown table columns with one compact artifact column:
  - `json`
  - `md`
  - `csv`
- Added per-run persisted detail CSV links through `/api/backtest/history`.
- Preserved selected warehouse target behavior:
  - local target artifact links keep `target=local`
  - remote target artifact links continue to rely on API defaults
- Preserved quant detail filter propagation for `quant-backtest` rows:
  - `family`
  - `label`
  - `category`
- Kept regular `backtest` row artifact links unfiltered.

## Changed Files

- `src/app/backtest/page.tsx`
- `tests/unit/backtestPage.test.ts`
- `docs/checkpoints/phase-4-backtest-page-csv-artifacts.md`

## Database Migrations

None.

This checkpoint changes page link generation only. It does not alter schema, SQL, ingestion, report payloads, or stored rows.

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
GET http://127.0.0.1:49315/backtest?target=local&runType=quant-backtest&family=trend_momentum&label=watch&category=runes
```

## Verification Result

- Diff check passed.
- Focused page test passed:
  - 1 file
  - 6 tests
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
- `phase verify --include-unit-tests` completed read-only verification:
  - overall report `ok: no`
  - passed: 14
  - warnings: 1
  - blocked: 3
  - warning: local cache exceeded the 60 minute freshness target by 13 minutes
  - blocked: remote sync not configured because `DATABASE_URL` is missing
  - blocked: local sync not configured because `POT_LOCAL_DATABASE_URL` is missing
  - blocked: protected hourly cron missing refresh secret and `DATABASE_URL`
  - bounded phase unit suite: 11 files, 175 tests

## UI / Browser Verification

Local production page smoke returned HTTP 200 for:

```text
http://127.0.0.1:49315/backtest?target=local&runType=quant-backtest&family=trend_momentum&label=watch&category=runes
```

Observed checks:

- Warehouse evidence section rendered.
- Local warehouse target rendered.
- CSV history export link rendered with:
  - `format=csv`
  - `limit=8`
  - `target=local`
  - `runType=quant-backtest`
- HTML did not contain `postgres://`.
- HTML did not contain `password`.

The temporary local production server was stopped after verification. A follow-up port check confirmed no listener remained on `49315`.

## Data Verification

- No production deployment was attempted.
- No Vercel command was run.
- No git push was run.
- No Postgres write was attempted.
- No local cache write was required by this checkpoint.

## Strategy Test Result

No strategy algorithm changed.

This checkpoint only exposes existing persisted CSV report routes from the backtest page.

## Production Deployment Verification

Not run.

The user explicitly asked to continue locally and defer Vercel reconnection.

## Known Risks

- Real persisted run detail artifacts still require a configured warehouse.
- Detail filtering is still applied after the bounded persisted detail query, so `tradeLimit` can limit matching filtered rows.
- Production remains behind local work until Vercel deployment is resumed.

## Next Checkpoint

Continue local Phase 4 by adding a compact persisted-run drilldown summary in the page, or validate persisted run artifacts against real warehouse rows once a local warehouse URL is available. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`34c31e09fd0e2d7abec85bb7febb2c2fd42fbee2`

## Git Tag

`phase-4-backtest-page-csv-artifacts-local`
