# Checkpoint: phase-3-ui-smoke-content-assertions

## Phase

Phase 3: deployment smoke quality hardening.

## Objective

Make production smoke fail when Phase 3 HTML routes return a blank shell, wrong route, or non-HTML response while still preserving the existing API and Phase 1 readiness checks.

## Completed Work

- Added `text/html` and visible body-marker assertions to the static page smoke probes:
  - `/`
  - `/dashboard`
  - `/scanner`
  - `/market`
  - `/quant`
  - `/backtest`
  - `/sources`
- Added the same HTML/body assertion to the dynamic market asset page selected from `/api/market`.
- Kept the existing probe engine unchanged; this reuses the existing `expectedContentType` and `bodyIncludes` support.
- Added a regression test proving a `200` dashboard page with missing expected content fails production smoke.
- Updated negative-path smoke fixtures so unrelated page probes remain valid while each test isolates the failure it is asserting.

## Changed Files

- `docs/checkpoints/phase-3-ui-smoke-content-assertions.md`
- `src/lib/ingestion/productionSmoke.ts`
- `tests/unit/productionSmoke.test.ts`

## Database Migrations

None.

This is a read-only deployment verification improvement. It does not write Postgres rows or alter schemas.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/productionSmoke.test.ts
npm.cmd run typecheck
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify
npm.cmd run cli -- data refresh
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- deploy smoke --url http://127.0.0.1:49187 --concurrency 1 --retry-count 1 --retry-delay-ms 250
npm.cmd run cli -- deploy smoke --url http://127.0.0.1:49187 --concurrency 1 --retry-count 1 --retry-delay-ms 250
```

## Verification Result

- Focused production smoke tests passed: 1 file, 12 tests.
- Typecheck passed.
- Full unit suite passed: 29 files, 254 tests.
- Lint passed with zero warnings.
- Production build passed.
- Initial `phase verify` reported a local cache freshness warning at 63 minutes.
- `data refresh` saved 1134 market snapshots, 3348 exchange edges, and 29 raw samples without tracked file churn.
- Final `phase verify --include-unit-tests` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials.
  - passed checks: `15`.
  - warnings: `0`.
  - blocked checks: `3`.
  - bounded Phase 1 unit suite passed: 11 files, 167 tests.

## UI / Browser Verification

- Local production server was started on port `49187`.
- First local smoke run intentionally revealed the server had been started without a refresh secret:
  - page probes, including the new HTML body checks, passed.
  - refresh probes failed because unauthorized `/api/refresh` and `/api/cron/refresh` returned `200`.
- The local server was restarted on the same port with a temporary `CRON_SECRET=local-smoke-secret`.
- Final local production `deploy smoke` returned:
  - smoke ok: `yes`.
  - phase 1 ready: `no`.
  - `/`: HTTP 200, `text/html; charset=utf-8`, pass, `1606ms`.
  - `/dashboard`: HTTP 200, `text/html; charset=utf-8`, pass, `1071ms`.
  - `/scanner`: HTTP 200, `text/html; charset=utf-8`, pass, `694ms`.
  - `/market`: HTTP 200, `text/html; charset=utf-8`, pass, `345ms`.
  - `/quant`: HTTP 200, `text/html; charset=utf-8`, pass, `452ms`.
  - `/backtest`: HTTP 200, `text/html; charset=utf-8`, pass, `259ms`.
  - `/sources`: HTTP 200, `text/html; charset=utf-8`, pass, `920ms`.
  - dynamic market asset page `/market/poe2scout%3Aunique-14035`: HTTP 200, `text/html; charset=utf-8`, pass, `753ms`.
  - `POST /api/refresh`: expected 401, actual 401, pass.
  - `GET /api/cron/refresh`: expected 401, actual 401, pass.
- Phase 1 readiness is expected to remain `no` locally because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.
- The temporary local production server was stopped after verification.

## Data Verification

- No live Postgres rows were written.
- `data refresh` updated only local ignored cache state; `git status` remained limited to the source, test, and checkpoint files.

## Production Deployment Verification

- Implementation commit `10e63b99d49edcf257a755071c284d407e61aee8` was pushed to `origin/main`.
- Git tag `phase-3-ui-smoke-content-assertions-prod` was pushed.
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

- Page smoke markers are visible UI text. If the page copy changes intentionally, the marker list should be updated with the copy change.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Vercel production deployment may remain blocked by the connected team's fair-use state.

## Next Checkpoint

Continue Phase 3 hardening by adding browser-level screenshot verification for the now-fast Phase 3 routes, or move remaining heavy research work behind explicit drilldowns if new smoke evidence identifies another hot route.
