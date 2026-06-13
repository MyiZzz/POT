# Checkpoint: phase-3-dashboard-cached-strategy-evidence

## Phase

Phase 3: Dashboard first-screen runtime hardening.

## Objective

Avoid rescanning all short-term strategies during dashboard SSR when current cached strategies are already available and compatible with the execution-economics fields.

## Completed Work

- Extracted `buildDryRunEvidence()` from `runDryRun()` so graph audit, audit guide, notes, and next validation target can be built from an existing strategy list.
- Kept `runDryRun()` behavior unchanged by delegating to the new helper after `scanStrategies()`.
- Updated `getDashboardData()` to use cached strategies when they are non-empty and include execution economics.
- Preserved the full `runDryRun()` fallback for empty caches or legacy cached strategies missing `volumeMinEx` / `roundingLossEx`.
- Added direct unit coverage proving dashboard cached strategies bypass `runDryRun()` and legacy cached strategies still trigger the full dry-run fallback.

## Changed Files

- `docs/checkpoints/phase-3-dashboard-cached-strategy-evidence.md`
- `src/lib/dashboard.ts`
- `src/lib/simulation/dryRun.ts`
- `tests/unit/dashboardData.test.ts`

## Database Migrations

None.

This is a read-only dashboard data-loading change. It does not write Postgres rows or alter schemas.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/dashboardData.test.ts tests/unit/dashboard.test.ts tests/unit/strategies.test.ts
npm.cmd run typecheck
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- deploy smoke --url http://127.0.0.1:49184 --timeout-ms 30000 --retry-count 0 --concurrency 1 --format markdown
curl.exe --max-time 30 -s -o NUL -w "dashboard status=%{http_code} ttfb=%{time_starttransfer}s total=%{time_total}s\n" http://127.0.0.1:49184/dashboard
curl.exe --max-time 30 -s -o NUL -w "sources status=%{http_code} ttfb=%{time_starttransfer}s total=%{time_total}s\n" http://127.0.0.1:49184/sources
```

## Verification Result

- Focused dashboard/strategy tests passed: 3 files, 34 tests.
- Typecheck passed.
- Full unit suite passed: 29 files, 251 tests.
- Lint passed.
- Production build passed and still includes `/dashboard`.
- First `phase verify --include-unit-tests` had one transient POE2Scout source validation warning: `This operation was aborted`.
- Retried `phase verify --include-unit-tests` successfully:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials.
  - passed checks: `15`.
  - warnings: `0`.
  - blocked checks: `3`.
  - local cache freshness passed with age `21` minutes.
  - bounded Phase 1 unit suite passed: 11 files, 166 tests.

## Runtime Measurement

- Local TS runtime measurement of `getDashboardData()` after this change:
  - total: `6302ms`
  - strategies: `5`
  - dry-run strategies: `5`
  - graph audit retained edges: `180`
  - quant signals: `90`
  - quant replay trades: `12`
- Earlier component timing in the same run showed `scanStrategies()` inside `runDryRun()` was a major dashboard cost; graph audit alone measured about `42ms` on fixture state.
- This checkpoint removes the dashboard's cached-strategy rescan, but `buildQuantSignalReport()` and `runQuantSignalBacktest()` remain substantial dashboard SSR costs.

## UI / Browser Verification

- Local production server was started on port `49184` with a temporary `CRON_SECRET=codex-smoke-secret` so unauthorized refresh probes exercise the 401 path.
- Direct probes after pending dashboard requests drained returned:
  - `/dashboard`: HTTP `200`, TTFB `5.542375s`, total `5.548835s`
  - `/sources`: HTTP `200`, TTFB `3.876988s`, total `3.888218s`
- Local production `deploy smoke` against port `49184` with low concurrency returned:
  - smoke ok: `yes`
  - phase 1 ready: `no`
  - `/dashboard`: HTTP 200, pass, `5171ms`
  - `/scanner`: HTTP 200, pass, `832ms`
  - `/sources`: HTTP 200, pass, `842ms`
  - `POST /api/refresh`: expected 401, actual 401, pass
  - `GET /api/cron/refresh`: expected 401, actual 401, pass
- Phase 1 readiness is expected to remain `no` locally because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## Data Verification

- No live Postgres rows were written.
- The dashboard now trusts only non-empty cached strategies with execution-economics fields.
- Empty or legacy cached strategy files still force full dry-run regeneration before dashboard display.

## Strategy Test Result

- No strategy generation, route math, ROI formula, wear calculation, liquidity filter, playbook logic, or scanner/API strategy ranking changed.
- `runDryRun()` still calls `scanStrategies()` and returns the same shape.
- Dashboard avoids the rescan only when a current cached strategy list is already present.

## Production Deployment Verification

- Implementation commit `abb3b7d205250aebe7700a554117b0f888582534` was pushed to `origin/main`.
- Git tag `phase-3-dashboard-cached-strategy-evidence-prod` was pushed.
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

- `/dashboard` still spends significant SSR time in quant signal report and quant replay generation.
- The initial readiness polling used `/dashboard` and created overlapping expensive dashboard requests; final smoke evidence used low concurrency to avoid that local CPU artifact.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Vercel production deployment may remain blocked by the connected team's fair-use state.

## Next Checkpoint

Continue Phase 3 runtime hardening by caching or splitting dashboard quant report/replay work, with `/quant` retaining the deeper full research view.

## Commit Hash

`abb3b7d205250aebe7700a554117b0f888582534`

## Git Tag

`phase-3-dashboard-cached-strategy-evidence-prod`
