# Checkpoint: phase-3-backtest-page-history

## Phase

Phase 3: Backtest research workspace UI.

## Objective

Make the `/backtest` page expose persisted warehouse backtest evidence and reduce the default server-rendered replay workload so the page returns reliably in local production runtime verification.

## Completed Work

- Added a `Warehouse evidence` panel to `/backtest`.
- The panel reads the same persisted run history report used by `/api/backtest/history` and `report backtests`.
- The panel shows target, configured state, run count, limit, and recent persisted run metrics when available.
- The no-database state renders explicitly as `Persisted runs unavailable` with the safe missing-`DATABASE_URL` reason.
- Removed `/backtest` dependency on the broad dashboard data loader; the page now reads only market state, latest backtest, backtest history, and quant replay inputs.
- Added bounded query controls for quant replay: `horizonHours`, `top`, and `maxWindows`.
- Reduced default `/backtest` quant replay from `top=80, maxWindows=12` to `top=8, maxWindows=2`; heavier replay remains available through query parameters.
- Added a server-render unit test for the `/backtest` page persisted-history and unavailable states.

## Changed Files

- `docs/checkpoints/phase-3-backtest-page-history.md`
- `src/app/backtest/page.tsx`
- `tests/unit/backtestPage.test.ts`

## Database Migrations

None.

The UI reads existing backtest history report data and does not write to Postgres.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/backtestPage.test.ts tests/unit/backtestApi.test.ts tests/unit/backtest.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent run build
npm.cmd --silent test
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
git diff --check
curl.exe --max-time 60 --silent --output NUL --write-out "status=%{http_code} start=%{time_starttransfer} total=%{time_total} bytes=%{size_download}\n" http://127.0.0.1:49157/backtest
curl.exe --max-time 60 --silent http://127.0.0.1:49157/backtest
npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes
npm.cmd exec --package vercel@54.9.1 -- vercel inspect https://pot-puce-seven.vercel.app
```

## Verification Result

- Focused backtest page/API/replay tests passed: 3 files, 11 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 24 files, 242 tests.
- Production build passed and still includes `/backtest` plus `/api/backtest/history`.
- `git diff --check` passed with only Git line-ending warnings for tracked generated/type and TypeScript files.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked and local cache freshness is stale.
  - blocked requirements remain `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and `CRON_SECRET or POE2ARB_REFRESH_SECRET`.
  - bounded Phase 1 unit suite passed: 11 files, 166 tests.

## UI / Browser Verification

- Local production server was started with `npm.cmd run start -- --hostname 0.0.0.0 --port 49157`.
- Runtime probe for `http://127.0.0.1:49157/backtest` returned HTTP 200.
- Probe evidence after reducing default replay:
  - status: `200`
  - time to first byte: `20.129818s`
  - total: `20.140299s`
  - bytes: `46615`
- HTML contained:
  - `Warehouse evidence`
  - `Persisted runs unavailable`
  - `No persisted warehouse backtest runs available.`
- Before this change, local production `/backtest` timed out at 90-120s during verification. During debugging, the page also showed 40-61s responses before the dashboard-loader removal and default replay reduction.

## Data Verification

- No live Postgres rows were written.
- `/api/backtest/history` still returned the safe skipped report without credentials.
- The page uses the shared backtest history report builder, so CLI/API/page missing-database behavior stays consistent.

## Strategy Test Result

- No strategy generation, route math, ROI formula, wear calculation, liquidity filter, playbook logic, or backtest persistence logic changed.
- Quant replay defaults were reduced only for the server-rendered `/backtest` page; query parameters can still request larger bounded views.

## Production Deployment Verification

- Implementation commit `3806b517fe579a6477e606a9fbaec18a65f2692d` was pushed to `origin/main`.
- Git tag `phase-3-backtest-page-history-prod` was pushed.
- Manual production deploy command was attempted:
  - `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
- Vercel deployment is externally blocked:
  - `Error: Your Team exceeded our fair use limits and has been blocked.`
  - `Learn More: http://vercel.link/fair-use`
- Production alias inspection still points to the previous ready deployment:
  - alias: `https://pot-puce-seven.vercel.app`
  - deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - deployment url: `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
  - created: `Fri Jun 12 2026 22:58:02 GMT+0800`

## Known Risks

- `/backtest` is still a compute-heavy server-rendered page. Local production verification improved from timeout/40s+ behavior to a successful 20s response, but this remains slower than a lightweight dashboard route.
- Live persisted run rows appear only when the remote Postgres target is configured, reachable, and migrated.
- Production deployment remains dependent on the connected Vercel account accepting a new deploy.
- `phase verify` remains operationally blocked until production and local warehouse credentials plus protected cron secrets are configured.
- Production deployment remains externally blocked by the Vercel team fair-use limit, so the pushed implementation is not serving from the production alias yet.

## Next Checkpoint

Continue Phase 3 UI hardening by reducing server-side dashboard/backtest compute further, or move heavier quant replay exploration behind a client/API drilldown while keeping the first render responsive.

## Commit Hash

`3806b517fe579a6477e606a9fbaec18a65f2692d`

## Git Tag

`phase-3-backtest-page-history-prod`
