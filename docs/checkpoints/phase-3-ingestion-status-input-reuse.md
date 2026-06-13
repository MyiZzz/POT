# Checkpoint: phase-3-ingestion-status-input-reuse

## Phase

Phase 3: Dashboard and sources runtime hardening.

## Objective

Reduce duplicate cache, strategy, and backtest reads when dashboard-oriented pages already loaded the same data before building ingestion status.

## Completed Work

- Added optional `getIngestionStatus` inputs for already-loaded cache state, latest strategies, and latest backtest data.
- Accepted both direct values and in-flight promises so callers can preserve parallelism while avoiding duplicate storage reads.
- Updated `getDashboardData()` to share its market state, latest strategies, and latest backtest promises with ingestion status.
- Updated `/sources` to pass its loaded market state into ingestion status and reuse the resulting cache audit.
- Added unit coverage proving provided ingestion inputs bypass storage loading and the default no-input fallback still catches missing cache reads.

## Changed Files

- `docs/checkpoints/phase-3-ingestion-status-input-reuse.md`
- `src/app/sources/page.tsx`
- `src/lib/dashboard.ts`
- `src/lib/ingestion/status.ts`
- `tests/unit/ingestionStatusInputs.test.ts`

## Database Migrations

None.

This is a read-only data-loading change. It does not write Postgres rows or alter schemas.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/ingestionStatusInputs.test.ts tests/unit/dashboard.test.ts tests/unit/sourcesApi.test.ts
npm.cmd run typecheck
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- data refresh
npm.cmd run cli -- phase verify --include-unit-tests
curl.exe -s -o NUL -w "refresh status=%{http_code} total=%{time_total}s\n" -X POST http://127.0.0.1:49183/api/refresh
curl.exe -s -o NUL -w "cron status=%{http_code} total=%{time_total}s\n" http://127.0.0.1:49183/api/cron/refresh
curl.exe -s -o NUL -w "dashboard status=%{http_code} ttfb=%{time_starttransfer}s total=%{time_total}s\n" http://127.0.0.1:49183/dashboard
curl.exe -s -o NUL -w "sources status=%{http_code} ttfb=%{time_starttransfer}s total=%{time_total}s\n" http://127.0.0.1:49183/sources
npm.cmd run cli -- deploy smoke --url http://127.0.0.1:49183 --format markdown
git diff --check
```

## Verification Result

- Focused ingestion/dashboard/sources tests passed: 3 files, 12 tests.
- Typecheck passed.
- Full unit suite passed: 28 files, 249 tests.
- Lint passed.
- Production build passed.
- `git diff --check` passed with only Git line-ending warnings for touched TypeScript files.
- First `phase verify --include-unit-tests` reported one cache freshness warning because the ignored local cache was slightly stale.
- Refreshed ignored local cache with `npm.cmd run cli -- data refresh`:
  - saved market snapshots: `1134`
  - saved exchange edges: `3220`
  - saved raw samples: `29`
- Final `phase verify --include-unit-tests` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials.
  - passed checks: `15`.
  - warnings: `0`.
  - blocked checks: `3`.
  - local cache freshness passed with age `1` minute.
  - bounded Phase 1 unit suite passed: 11 files, 166 tests.

## UI / Browser Verification

- Local production server was started on port `49183` with a temporary `CRON_SECRET=codex-smoke-secret` so unauthorized refresh probes exercise the 401 path.
- Direct probes returned:
  - `POST /api/refresh`: HTTP `401`, total `0.030004s`
  - `GET /api/cron/refresh`: HTTP `401`, total `0.009973s`
  - `/dashboard`: HTTP `200`, TTFB `3.286457s`, total `3.289874s`
  - `/sources`: HTTP `200`, TTFB `6.510913s`, total `6.516551s`
- A first local smoke run without a local refresh secret returned HTTP `200` for refresh endpoints. That matched local auth semantics but did not satisfy production smoke expectations, so the server was restarted with the temporary secret above.
- Local production `deploy smoke` against port `49183` returned:
  - smoke ok: `yes`
  - phase 1 ready: `no`
  - `/dashboard`: HTTP 200, pass, `8249ms`
  - `/sources`: HTTP 200, pass, `542ms`
  - `POST /api/refresh`: expected 401, actual 401, pass
  - `GET /api/cron/refresh`: expected 401, actual 401, pass
- Phase 1 readiness is expected to remain `no` locally because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## Data Verification

- No live Postgres rows were written.
- The local cache refresh wrote ignored JSON runtime data only; no tracked data files changed.
- Dashboard and sources now reuse the same loaded market state for ingestion audit comparison.
- Dashboard also reuses the same latest strategies and latest backtest promises for ingestion summary counts.

## Strategy Test Result

- No strategy generation, route math, ROI formula, playbook logic, backtest ranking, or quant signal calculation changed.
- The change only reduces duplicate page-local data loading around ingestion status.

## Production Deployment Verification

- Implementation commit `659f9769be865aa8df4926abb89661be21b608d6` was pushed to `origin/main`.
- Git tag `phase-3-ingestion-status-input-reuse-prod` was pushed.
- Manual production deploy command was attempted:
  - `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
- Vercel deployment is externally blocked:
  - `Error: Your Team exceeded our fair use limits and has been blocked.`
- Production deployment listing shows no new deployment for this commit; newest ready production deployment remains about `17h` old at verification time.
- Production alias inspection still points to the previous ready deployment:
  - alias: `https://pot-puce-seven.vercel.app`
  - deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - deployment url: `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
  - created: `Fri Jun 12 2026 22:58:02 GMT+0800`

## Known Risks

- `/dashboard` still performs substantial quant and page-render work; this change removes duplicate reads but does not eliminate all first-render cost.
- `/sources` still builds a large warehouse status table; the warmed smoke result is faster than the direct cold probe.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Vercel production deployment may remain blocked by the connected team's fair-use state.

## Next Checkpoint

Continue Phase 3 hardening by reducing dashboard quant/report render cost or by adding browser-level layout assertions for the optimized pages.

## Commit Hash

`659f9769be865aa8df4926abb89661be21b608d6`

## Git Tag

`phase-3-ingestion-status-input-reuse-prod`
