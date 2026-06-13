# Phase 4 Checkpoint: Backtest Page Warehouse Target Controls

## Phase

Phase 4 - Long-Term Quant Signals

## Objective

Add persisted warehouse target controls to `/backtest` so local research can switch the page's stored backtest evidence between remote and local warehouses while keeping Vercel deployment deferred.

## Completed Work

- Added page-level parsing for persisted warehouse target parameters:
  - `target=remote`
  - `target=local`
  - `dbTarget=remote`
  - `dbTarget=local`
- Preserved the existing default target:
  - `/backtest` still reads remote persisted history by default.
- Passed the selected target into `buildBacktestRunHistoryReport`.
- Added Remote and Local warehouse controls to the warehouse evidence panel.
- Kept run-type filters and warehouse target filters composable:
  - remote + all
  - remote + backtest
  - remote + quant-backtest
  - local + all
  - local + backtest
  - local + quant-backtest
- Updated the Markdown history export link so it preserves both active target and active run type.
- Added a page test for `target=local&runType=backtest`.

## Changed Files

- `src/app/backtest/page.tsx`
- `tests/unit/backtestPage.test.ts`
- `docs/checkpoints/phase-4-backtest-page-target-controls.md`

## Database Migrations

None.

This checkpoint changes page-level report selection only. It does not alter warehouse schema, SQL, migrations, stored rows, or ingestion behavior.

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
GET http://127.0.0.1:49311/backtest?target=local&runType=backtest
```

## Verification Result

- Focused page test passed:
  - 1 file
  - 5 tests
- TypeScript passed:
  - `next typegen`
  - `tsc --noEmit`
- Full unit suite passed:
  - 29 files
  - 275 tests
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
http://127.0.0.1:49311/backtest?target=local&runType=backtest
```

Observed checks:

- Warehouse evidence section rendered.
- Local warehouse target rendered.
- Local missing-credential reason rendered.
- Backtest run-type scope rendered.
- Markdown history export preserved `target=local&runType=backtest`.
- HTML did not contain `postgres://`.
- HTML did not contain `password`.

The temporary local production server was stopped after verification. A follow-up port check confirmed no listener remained on `49311`.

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

- Real non-empty filtered warehouse evidence still requires a configured `DATABASE_URL` or `POT_LOCAL_DATABASE_URL`.
- The page target switch only changes persisted history evidence. It does not switch the local fixture/cache replay used by the rest of the page.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Production remains behind local work until Vercel is resumed.

## Next Checkpoint

Continue local Phase 4 by expanding persisted quant backtest detail reporting or by adding stored-run drilldowns that summarize returned trade payloads by family, label, and category. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`ada534c41c8865015d6c217227f555086d4d1a0a`

## Git Tag

`phase-4-backtest-page-target-controls-local`
