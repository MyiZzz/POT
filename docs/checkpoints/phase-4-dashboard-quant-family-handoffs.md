# Phase 4 Checkpoint: Dashboard Quant Family Handoffs

## Phase

Phase 4 - Long-Term Quant Signals

## Objective

Turn the dashboard replay family summary into actionable handoffs so each quant family can open the filtered signal and replay views directly from the first screen.

## Completed Work

- Added `dashboardQuantFamilyHref` for dashboard quant family links.
- Added `signals / replay` links to each dashboard replay family row.
- Signal links open filtered `/quant` views:
  - `/quant?family=trend_momentum`
  - `/quant?family=mean_reversion`
  - `/quant?family=volume_expansion`
- Replay links open filtered `/backtest` views with persisted quant run scope:
  - `/backtest?family=...&runType=quant-backtest`
- Preserved locale handling by passing the generated hrefs through `localeHref`.
- Preserved existing dashboard KPIs, replay metrics, equity chart, leader lists, ingestion panel, source health panel, and scanner panel.

## Changed Files

- `src/lib/dashboard.ts`
- `src/app/page.tsx`
- `tests/unit/dashboard.test.ts`
- `docs/checkpoints/phase-4-dashboard-quant-family-handoffs.md`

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
GET http://127.0.0.1:49318/
```

## Verification Result

- Diff check passed.
- Focused dashboard tests passed:
  - 2 files
  - 11 tests
- TypeScript passed:
  - `next typegen`
  - `tsc --noEmit`
- Full unit suite passed:
  - 30 files
  - 288 tests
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
  - warning: local cache exceeded the 60 minute freshness target by 29 minutes
  - blocked: remote sync not configured because `DATABASE_URL` is missing
  - blocked: local sync not configured because `POT_LOCAL_DATABASE_URL` is missing
  - blocked: protected hourly cron missing refresh secret and `DATABASE_URL`
  - bounded phase unit suite: 11 files, 175 tests

## UI / Browser Verification

Local production dashboard smoke returned HTTP 200 for:

```text
http://127.0.0.1:49318/
```

Observed checks:

- Replay family table rendered.
- `trend_momentum` signal link rendered as `/quant?family=trend_momentum`.
- `trend_momentum` replay link rendered as `/backtest?family=trend_momentum&runType=quant-backtest`.
- `mean_reversion` replay link rendered as `/backtest?family=mean_reversion&runType=quant-backtest`.
- HTML did not contain `postgres://`.
- HTML did not contain `password`.

The temporary local production server was stopped after verification. A follow-up port check confirmed no listener remained on `49318`.

## Data Verification

- No production deployment was attempted.
- No Vercel command was run.
- No git push was run.
- No Postgres write was attempted.
- No local cache write was required by this checkpoint.

## Strategy Test Result

No strategy algorithm changed.

This checkpoint only exposes existing quant family filters from the dashboard.

## Production Deployment Verification

Not run.

The user explicitly asked to continue locally and defer Vercel reconnection.

## Known Risks

- Dashboard links use bounded local dashboard family scopes, not full warehouse query validation.
- Real cloud/local sync evidence still requires configured `DATABASE_URL` and `POT_LOCAL_DATABASE_URL`.
- Production remains behind local work until Vercel deployment is resumed.

## Next Checkpoint

Continue local Phase 4 by adding category-level dashboard handoffs or by validating filtered family views against real warehouse rows once a local warehouse URL is available. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`373bc6ead9cf579f0db0caf7dd637d8bdab8f21c`

## Git Tag

`phase-4-dashboard-quant-family-handoffs-local`
