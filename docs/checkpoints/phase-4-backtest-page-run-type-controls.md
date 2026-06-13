# Phase 4 Checkpoint: Backtest Page Run Type Controls

## Phase

Phase 4 - Long-Term Quant Signals

## Objective

Add persisted backtest run-type controls to `/backtest` so local warehouse evidence can be filtered between regular strategy backtests and quant signal backtests without using Vercel or requiring warehouse credentials.

## Completed Work

- Added page-level parsing for persisted run type filters:
  - `runType=backtest`
  - `runType=quant-backtest`
  - `type=backtest`
  - `type=quant-backtest`
- Passed the selected run type into the existing persisted history report builder.
- Added warehouse evidence controls on `/backtest`:
  - All stored runs
  - Backtest strategy replay
  - Quant Backtest signal replay
- Preserved the existing default behavior:
  - remote target
  - limit 8
  - no run-type filter when the page has no run-type query parameter
- Updated the warehouse Markdown export link so it preserves the active run-type filter.
- Added a run-type KPI to make the selected persisted evidence scope visible.
- Added page tests for default and filtered persisted warehouse evidence behavior.

## Changed Files

- `src/app/backtest/page.tsx`
- `tests/unit/backtestPage.test.ts`
- `docs/checkpoints/phase-4-backtest-page-run-type-controls.md`

## Database Migrations

None.

This checkpoint only reuses the existing persisted backtest history report path and does not alter warehouse schema, query shape, or stored rows.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/backtestPage.test.ts
npm.cmd run typecheck
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify --include-unit-tests
```

Local production page smoke:

```text
GET http://127.0.0.1:49310/backtest?runType=quant-backtest
```

## Verification Result

- Focused page test passed:
  - 1 file
  - 4 tests
- TypeScript passed:
  - `next typegen`
  - `tsc --noEmit`
- Full unit suite passed:
  - 29 files
  - 274 tests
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

## UI / Browser Verification

Local production page smoke returned HTTP 200 for:

```text
http://127.0.0.1:49310/backtest?runType=quant-backtest
```

Observed checks:

- Warehouse evidence section rendered.
- Quant Backtest run-type control rendered.
- `quant-backtest` selected scope rendered in the page HTML.
- Markdown history export preserved `runType=quant-backtest`.
- HTML did not contain `postgres://`.
- HTML did not contain `password`.

The temporary local production server was stopped after verification. A follow-up `netstat -ano | findstr ":49310"` check returned no rows.

## Data Verification

- No production deployment was attempted.
- No Vercel command was run.
- No git push was run.
- No Postgres write was attempted.
- No local cache write was required by this checkpoint.

## Strategy Test Result

No strategy algorithm changed.

Existing quant replay and backtest behavior remained covered by:

- focused `/backtest` page tests
- full unit suite
- production build
- read-only phase verification

## Production Deployment Verification

Not run.

The user explicitly asked to continue locally and defer Vercel reconnection.

## Known Risks

- Real non-empty filtered warehouse evidence still requires a configured `DATABASE_URL`.
- The `/backtest` page still reads remote persisted history by default; local warehouse targeting remains available through the report/API/CLI paths rather than this page control.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Production remains behind local work until Vercel is resumed.

## Next Checkpoint

Continue local Phase 4 by expanding persisted quant backtest detail reporting, or by adding a warehouse target control to `/backtest` if local warehouse evidence becomes available. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`511b4dad3c84aa2eb5a1c7a0c10bae1362cbc1f4`

## Git Tag

`phase-4-backtest-page-run-type-controls-local`
