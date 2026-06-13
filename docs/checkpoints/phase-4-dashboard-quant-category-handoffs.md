# Phase 4 Checkpoint: Dashboard Quant Category Handoffs

## Phase

Phase 4 - Long-Term Quant Signals

## Objective

Add category-level dashboard handoffs so the first-screen quant replay summary can drill from family performance into filtered category signal and replay views.

## Completed Work

- Added `dashboardQuantReplayCategories` to summarize top quant replay categories.
- Added `DASHBOARD_QUANT_CATEGORY_TOP` with a top-5 dashboard limit.
- Sorted replay categories by:
  - signal count
  - average return
  - category name
- Added `dashboardQuantCategoryHref` for category filtered links.
- Added a compact `Replay category` table to the dashboard Long-term quant panel.
- Added per-category `signals / replay` links:
  - `/quant?category=...`
  - `/backtest?category=...&runType=quant-backtest`
- Preserved existing replay family handoffs, quant KPIs, equity chart, leader lists, ingestion panel, source health panel, and scanner panel.

## Changed Files

- `src/lib/dashboard.ts`
- `src/app/page.tsx`
- `tests/unit/dashboard.test.ts`
- `docs/checkpoints/phase-4-dashboard-quant-category-handoffs.md`

## Database Migrations

None.

This checkpoint only adds local dashboard aggregation and links. It does not alter schema, SQL, ingestion, report payloads, stored rows, or Vercel configuration.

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
GET http://127.0.0.1:49319/
```

## Verification Result

- Diff check passed.
- Focused dashboard tests passed:
  - 2 files
  - 13 tests
- TypeScript passed:
  - `next typegen`
  - `tsc --noEmit`
- Full unit suite passed:
  - 30 files
  - 290 tests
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
  - warning: local cache exceeded the 60 minute freshness target by 34 minutes
  - blocked: remote sync not configured because `DATABASE_URL` is missing
  - blocked: local sync not configured because `POT_LOCAL_DATABASE_URL` is missing
  - blocked: protected hourly cron missing refresh secret and `DATABASE_URL`
  - bounded phase unit suite: 11 files, 175 tests

## UI / Browser Verification

Local production dashboard smoke returned HTTP 200 for:

```text
http://127.0.0.1:49319/
```

Observed checks:

- Replay category table rendered.
- Category signal links rendered with `/quant?category=...`.
- Category replay links rendered with `/backtest?category=...&runType=quant-backtest`.
- Replay family table still rendered.
- HTML did not contain `postgres://`.
- HTML did not contain `password`.

The temporary local production server was stopped after verification. A follow-up port check confirmed no listener remained on `49319`.

## Data Verification

- No production deployment was attempted.
- No Vercel command was run.
- No git push was run.
- No Postgres write was attempted.
- No local cache write was required by this checkpoint.

## Strategy Test Result

No strategy algorithm changed.

This checkpoint only exposes existing quant category filters from the dashboard.

## Production Deployment Verification

Not run.

The user explicitly asked to continue locally and defer Vercel reconnection.

## Known Risks

- Dashboard category handoffs use the bounded local dashboard replay window, not full warehouse validation.
- Real cloud/local sync evidence still requires configured `DATABASE_URL` and `POT_LOCAL_DATABASE_URL`.
- Production remains behind local work until Vercel deployment is resumed.

## Next Checkpoint

Continue local Phase 4 by adding persisted warehouse validation once a local warehouse URL is available, or improve dashboard/backtest handoffs for labels and presets using the same local-only workflow. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`f09386ac15cb609538fe3b1c70b94674c09baa44`

## Git Tag

`phase-4-dashboard-quant-category-handoffs-local`
