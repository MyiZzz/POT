# Phase 4 Checkpoint: Dashboard Quant Label Handoffs

## Phase

Phase 4 - Long-Term Quant Signals

## Objective

Add label-level dashboard handoffs so Watch, Accumulate Candidate, and Avoid risk leader groups can open filtered signal and replay views directly from the first screen.

## Completed Work

- Added `dashboardQuantLabelHref` for label filtered links.
- Added `signals / replay` links to dashboard quant leader group headings.
- Signal links open filtered `/quant` views:
  - `/quant?label=watch`
  - `/quant?label=accumulate_candidate`
  - `/quant?label=avoid_distribution_risk`
- Replay links open filtered `/backtest` views with persisted quant run scope:
  - `/backtest?label=...&runType=quant-backtest`
- Preserved existing dashboard family and category handoffs.
- Preserved existing quant KPIs, replay metrics, equity chart, leader rows, ingestion panel, source health panel, and scanner panel.

## Changed Files

- `src/lib/dashboard.ts`
- `src/app/page.tsx`
- `tests/unit/dashboard.test.ts`
- `docs/checkpoints/phase-4-dashboard-quant-label-handoffs.md`

## Database Migrations

None.

This checkpoint only adds local URL generation and dashboard links. It does not alter schema, SQL, ingestion, report payloads, stored rows, or Vercel configuration.

## Commands Run

```bash
git diff --check
npm.cmd --silent test -- tests/unit/dashboard.test.ts tests/unit/dashboardData.test.ts
npm.cmd run typecheck
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify --include-unit-tests
```

Local production page smoke:

```text
GET http://127.0.0.1:49320/
```

## Verification Result

- Diff check passed.
- Focused dashboard tests passed:
  - 2 files
  - 14 tests
- TypeScript passed:
  - `next typegen`
  - `tsc --noEmit`
- Full unit suite passed:
  - 30 files
  - 291 tests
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
  - warning: local cache exceeded the 60 minute freshness target by 39 minutes
  - blocked: remote sync not configured because `DATABASE_URL` is missing
  - blocked: local sync not configured because `POT_LOCAL_DATABASE_URL` is missing
  - blocked: protected hourly cron missing refresh secret and `DATABASE_URL`
  - bounded phase unit suite: 11 files, 175 tests

## UI / Browser Verification

Local production dashboard smoke returned HTTP 200 for:

```text
http://127.0.0.1:49320/
```

Observed checks:

- Label signal links rendered with `/quant?label=...`.
- Label replay links rendered with `/backtest?label=...&runType=quant-backtest`.
- Replay category table still rendered.
- Replay family table still rendered.
- HTML did not contain `postgres://`.
- HTML did not contain `password`.

The temporary local production server was stopped after verification. A follow-up port check confirmed no listener remained on `49320`.

## Data Verification

- No production deployment was attempted.
- No Vercel command was run.
- No git push was run.
- No Postgres write was attempted.
- No local cache write was required by this checkpoint.

## Strategy Test Result

No strategy algorithm changed.

This checkpoint only exposes existing quant label filters from the dashboard.

## Production Deployment Verification

Not run.

The user explicitly asked to continue locally and defer Vercel reconnection.

## Known Risks

- Dashboard label handoffs use current local dashboard filters and bounded local replay, not full warehouse validation.
- Real cloud/local sync evidence still requires configured `DATABASE_URL` and `POT_LOCAL_DATABASE_URL`.
- Production remains behind local work until Vercel deployment is resumed.

## Next Checkpoint

Continue local Phase 4 by adding preset-level dashboard handoffs or by validating filtered views against real warehouse rows once a local warehouse URL is available. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`580f5226b25742d52ee760dfb0e873bb754fbb22`

## Git Tag

`phase-4-dashboard-quant-label-handoffs-local`
