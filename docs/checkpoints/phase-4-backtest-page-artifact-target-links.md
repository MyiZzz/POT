# Phase 4 Checkpoint: Backtest Page Artifact Target Links

## Phase

Phase 4 - Long-Term Quant Signals

## Objective

Preserve the selected warehouse target on `/backtest` persisted run artifact links so local warehouse evidence rows open local detail artifacts instead of falling back to remote.

## Completed Work

- Updated `/backtest` run detail artifact link generation.
- Passed the active persisted warehouse target into per-run JSON and Markdown links.
- Preserved existing remote default behavior:
  - remote artifact links omit `target=remote`
  - API defaults remain unchanged
- Added `target=local` to per-run JSON and Markdown artifact links only when the page is viewing local warehouse evidence.
- Added a focused page test for local quant backtest run artifact links.

## Changed Files

- `src/app/backtest/page.tsx`
- `tests/unit/backtestPage.test.ts`
- `docs/checkpoints/phase-4-backtest-page-artifact-target-links.md`

## Database Migrations

None.

This checkpoint changes page-level links only. It does not alter warehouse schema, SQL, migrations, ingestion, stored rows, or report payloads.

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
GET http://127.0.0.1:49312/backtest?target=local&runType=quant-backtest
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
  - 279 tests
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
http://127.0.0.1:49312/backtest?target=local&runType=quant-backtest
```

Observed checks:

- Warehouse evidence section rendered.
- Local warehouse target rendered.
- Quant backtest scope rendered.
- Markdown history export preserved `target=local&runType=quant-backtest`.
- HTML did not contain `postgres://`.
- HTML did not contain `password`.

The temporary local production server was stopped after verification. A follow-up port check confirmed no listener remained on `49312`.

## Data Verification

- No production deployment was attempted.
- No Vercel command was run.
- No git push was run.
- No Postgres write was attempted.
- No local cache write was required by this checkpoint.

## Strategy Test Result

No strategy algorithm changed.

This checkpoint only preserves warehouse target context when opening stored run artifacts from the `/backtest` table.

## Production Deployment Verification

Not run.

The user explicitly asked to continue locally and defer Vercel reconnection.

## Known Risks

- Real non-empty local artifact links still require a configured `POT_LOCAL_DATABASE_URL`.
- The page can only render local run artifact rows when the local warehouse query returns persisted runs.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Production remains behind local work until Vercel is resumed.

## Next Checkpoint

Continue local Phase 4 by adding stored-run detail drilldown controls or filters that make persisted quant summaries easier to inspect from CLI/API artifacts. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`c01a59d763f447b3c28c2e374b8be3690495e32a`

## Git Tag

`phase-4-backtest-page-artifact-target-links-local`
