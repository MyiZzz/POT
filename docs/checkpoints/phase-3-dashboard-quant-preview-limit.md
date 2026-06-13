# Checkpoint: phase-3-dashboard-quant-preview-limit

## Phase

Phase 3: Dashboard quant preview runtime hardening.

## Objective

Reduce dashboard SSR quant cost by making the dashboard use a bounded first-screen quant preview while preserving the full default depth for `/quant`, CLI, and API research paths.

## Completed Work

- Added optional `assetLimit` support to `buildQuantSignalReport()`.
- Kept the default quant report asset limit at `120`, preserving existing full-depth behavior for callers that do not opt in.
- Added optional `assetLimit` passthrough to `runQuantSignalBacktest()`.
- Added dashboard-specific `DASHBOARD_QUANT_ASSET_LIMIT = 60`.
- Updated `getDashboardData()` to use the dashboard asset limit for quant signal buckets and dashboard quant replay.
- Added tests proving:
  - quant report source assets can be bounded,
  - dashboard quant replay remains bounded,
  - dashboard passes the quant asset limit into report and replay calls.

## Changed Files

- `docs/checkpoints/phase-3-dashboard-quant-preview-limit.md`
- `src/lib/dashboard.ts`
- `src/lib/quant/backtest.ts`
- `src/lib/quant/signals.ts`
- `tests/unit/dashboard.test.ts`
- `tests/unit/dashboardData.test.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

None.

This is a read-only quant preview change. It does not write Postgres rows or alter schemas.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/quantSignals.test.ts tests/unit/dashboard.test.ts tests/unit/dashboardData.test.ts
npm.cmd run typecheck
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- deploy smoke --url http://127.0.0.1:49185 --timeout-ms 30000 --retry-count 0 --concurrency 1 --format markdown
curl.exe --max-time 30 -s -o NUL -w "dashboard status=%{http_code} ttfb=%{time_starttransfer}s total=%{time_total}s\n" http://127.0.0.1:49185/dashboard
curl.exe --max-time 30 -s -o NUL -w "quant status=%{http_code} ttfb=%{time_starttransfer}s total=%{time_total}s\n" http://127.0.0.1:49185/quant
curl.exe --max-time 30 -s -o NUL -w "refresh status=%{http_code} total=%{time_total}s\n" -X POST http://127.0.0.1:49185/api/refresh
```

## Verification Result

- Focused quant/dashboard tests passed: 3 files, 31 tests.
- Typecheck passed.
- Full unit suite passed: 29 files, 252 tests.
- Lint passed.
- Production build passed and still includes `/dashboard` and `/quant`.
- `phase verify --include-unit-tests` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials.
  - passed checks: `15`.
  - warnings: `0`.
  - blocked checks: `3`.
  - local cache freshness passed with age `35` minutes.
  - bounded Phase 1 unit suite passed: 11 files, 166 tests.

## Runtime Measurement

- Local TS runtime comparison:
  - quant report, `assetLimit=120`: `2787ms`, `90` signals
  - quant report, `assetLimit=60`: `1648ms`, `90` signals
  - quant replay, `assetLimit=120`: `2629ms`, `12` trades
  - quant replay, `assetLimit=60`: `1709ms`, `12` trades
  - `getDashboardData()` after this change: `3993ms`, `90` signals, `12` replay trades
- The full `/quant` page remains a deeper research route and does not use the dashboard preview limit.

## UI / Browser Verification

- Local production server was started on port `49185` with a temporary `CRON_SECRET=codex-smoke-secret` so unauthorized refresh probes exercise the 401 path.
- Readiness polling used `/api/sources` to avoid creating overlapping dashboard SSR requests.
- Direct probes returned:
  - `/dashboard`: HTTP `200`, TTFB `3.719440s`, total `3.731107s`
  - `/quant`: HTTP `200`, TTFB `11.400138s`, total `11.407174s`
  - `POST /api/refresh`: HTTP `401`, total `3.048616s`
- Local production `deploy smoke` against port `49185` with low concurrency returned:
  - smoke ok: `yes`
  - phase 1 ready: `no`
  - `/dashboard`: HTTP 200, pass, `3170ms`
  - `/quant`: HTTP 200, pass, `8787ms`
  - `/scanner`: HTTP 200, pass, `743ms`
  - `/sources`: HTTP 200, pass, `787ms`
  - `POST /api/refresh`: expected 401, actual 401, pass
  - `GET /api/cron/refresh`: expected 401, actual 401, pass
- Phase 1 readiness is expected to remain `no` locally because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## Data Verification

- No live Postgres rows were written.
- Default quant report and quant backtest depth remains unchanged unless a caller passes `assetLimit`.
- Dashboard receives a preview-sized quant source set while keeping top signal count and replay trade count unchanged.

## Strategy Test Result

- No short-term strategy generation, route math, ROI formula, wear calculation, liquidity filter, playbook logic, or scanner/API strategy ranking changed.
- Quant signal scoring formulas did not change.
- Only dashboard quant source breadth is bounded.

## Production Deployment Verification

- Implementation commit `b0b59dfe3389a1577564fdf532e4ca301185d7e8` was pushed to `origin/main`.
- Git tag `phase-3-dashboard-quant-preview-limit-prod` was pushed.
- Manual production deploy command was attempted:
  - `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
- Vercel deployment is externally blocked:
  - `Error: Your Team exceeded our fair use limits and has been blocked.`
- Production deployment listing shows no new deployment for this commit; newest ready production deployment remains about `18h` old at verification time.
- Production alias inspection still points to the previous ready deployment:
  - alias: `https://pot-puce-seven.vercel.app`
  - deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - deployment url: `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
  - created: `Fri Jun 12 2026 22:58:02 GMT+0800`

## Known Risks

- Dashboard quant counts now represent a bounded first-screen preview, not the full `/quant` research universe.
- `/quant` remains comparatively heavy because it intentionally keeps the deeper research view.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Vercel production deployment may remain blocked by the connected team's fair-use state.

## Next Checkpoint

Continue Phase 3 hardening by splitting or caching the full `/quant` research route, or by adding visible UI text clarifying dashboard quant data is a preview if product requirements need that distinction.

## Commit Hash

`b0b59dfe3389a1577564fdf532e4ca301185d7e8`

## Git Tag

`phase-3-dashboard-quant-preview-limit-prod`
