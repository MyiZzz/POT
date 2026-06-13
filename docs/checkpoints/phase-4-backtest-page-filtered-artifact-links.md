# Phase 4 Checkpoint: Backtest Page Filtered Artifact Links

## Phase

Phase 4 - Long-Term Quant Signals

## Objective

Carry active quant replay filters from `/backtest` into persisted quant run detail artifact links so UI-opened JSON and Markdown artifacts can focus on the same family, label, and category context.

## Completed Work

- Extended `/backtest` per-run artifact link generation with filter context.
- Added `family`, `label`, and `category` query params to JSON and Markdown run detail links when:
  - the stored run is a `quant-backtest`
  - the current page has active quant replay filters
- Preserved existing behavior for regular `backtest` rows:
  - no quant detail filters are added to regular strategy backtest artifacts
- Preserved selected warehouse target behavior:
  - local target links keep `target=local`
  - remote target links continue to rely on API defaults
- Added focused page coverage for local quant run artifact links carrying:
  - `target=local`
  - `family=trend_momentum`
  - `label=Watch`
  - `category=runes`

## Changed Files

- `src/app/backtest/page.tsx`
- `tests/unit/backtestPage.test.ts`
- `docs/checkpoints/phase-4-backtest-page-filtered-artifact-links.md`

## Database Migrations

None.

This checkpoint changes page link generation only. It does not alter warehouse schema, SQL, migrations, ingestion, report payload shape, or stored rows.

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
GET http://127.0.0.1:49314/backtest?target=local&runType=quant-backtest&family=trend_momentum&label=watch&category=runes
```

## Verification Result

- Focused page test passed:
  - 1 file
  - 6 tests
- TypeScript passed:
  - `next typegen`
  - `tsc --noEmit`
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

## UI / Browser Verification

Local production page smoke returned HTTP 200 for:

```text
http://127.0.0.1:49314/backtest?target=local&runType=quant-backtest&family=trend_momentum&label=watch&category=runes
```

Observed checks:

- Warehouse evidence section rendered.
- Local warehouse target rendered.
- Quant backtest scope rendered.
- Active replay filter context rendered.
- Markdown history export preserved `target=local&runType=quant-backtest`.
- HTML did not contain `postgres://`.
- HTML did not contain `password`.

The temporary local production server was stopped after verification. A follow-up port check confirmed no listener remained on `49314`.

## Data Verification

- No production deployment was attempted.
- No Vercel command was run.
- No git push was run.
- No Postgres write was attempted.
- No local cache write was required by this checkpoint.

## Strategy Test Result

No strategy algorithm changed.

This checkpoint only connects existing quant replay filters to stored quant run detail artifact links.

## Production Deployment Verification

Not run.

The user explicitly asked to continue locally and defer Vercel reconnection.

## Known Risks

- Filtered artifact links require a configured warehouse to return non-empty persisted run rows.
- Detail filtering is still applied after the bounded persisted detail query, so `tradeLimit` can limit matching filtered rows.
- Page filters are only attached to `quant-backtest` run artifact links; regular `backtest` run artifacts intentionally remain unfiltered.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Production remains behind local work until Vercel is resumed.

## Next Checkpoint

Continue local Phase 4 by adding stored quant detail CSV exports or by adding a compact artifact drilldown affordance once real warehouse rows are available locally. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`54968a79caaed0e735bf3fa6797d1da42afff547`

## Git Tag

`phase-4-backtest-page-filtered-artifact-links-local`
