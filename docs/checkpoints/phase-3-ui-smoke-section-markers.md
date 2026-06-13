# Checkpoint: phase-3-ui-smoke-section-markers

## Phase

Phase 3: deployment smoke quality hardening.

## Objective

Make production smoke verify that Phase 3 pages render the expected operating sections, not just a single route-identifying string.

## Completed Work

- Extended production smoke `bodyIncludes` to accept either a single marker or an array of required markers.
- Kept all existing API smoke probes compatible with their single-marker checks.
- Required multiple visible section markers for Phase 3 page routes:
  - `/`
  - `/dashboard`
  - `/scanner`
  - `/market`
  - `/quant`
  - `/backtest`
  - `/sources`
  - dynamic `/market/[assetId]`
- Added a regression test proving a page fails smoke when it renders the route identity but misses another required section marker.
- Updated smoke fixtures to model the required operating sections for each page.

## Changed Files

- `docs/checkpoints/phase-3-ui-smoke-section-markers.md`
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
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- deploy smoke --url http://127.0.0.1:49188 --concurrency 1 --retry-count 1 --retry-delay-ms 250
```

## Verification Result

- Focused production smoke tests passed: 1 file, 13 tests.
- Typecheck initially caught a TypeScript union narrowing issue in the marker helper; the helper was fixed with an explicit string branch.
- Typecheck passed after the fix.
- Full unit suite passed: 29 files, 255 tests.
- Lint passed with zero warnings.
- Production build passed.
- `phase verify --include-unit-tests` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials.
  - passed checks: `15`.
  - warnings: `0`.
  - blocked checks: `3`.
  - local cache freshness passed with age `19` minutes.
  - bounded Phase 1 unit suite passed: 11 files, 168 tests.

## UI / Browser Verification

- Local production server was started on port `49188` with a temporary `CRON_SECRET=local-smoke-secret`.
- Readiness polling used `/api/sources`.
- Local production `deploy smoke` returned:
  - smoke ok: `yes`.
  - phase 1 ready: `no`.
  - `/`: HTTP 200, `text/html; charset=utf-8`, pass, `2803ms`.
  - `/dashboard`: HTTP 200, `text/html; charset=utf-8`, pass, `1343ms`.
  - `/scanner`: HTTP 200, `text/html; charset=utf-8`, pass, `956ms`.
  - `/market`: HTTP 200, `text/html; charset=utf-8`, pass, `516ms`.
  - `/quant`: HTTP 200, `text/html; charset=utf-8`, pass, `547ms`.
  - `/backtest`: HTTP 200, `text/html; charset=utf-8`, pass, `261ms`.
  - `/sources`: HTTP 200, `text/html; charset=utf-8`, pass, `1325ms`.
  - dynamic market asset page `/market/poe2scout%3Aunique-14035`: HTTP 200, `text/html; charset=utf-8`, pass, `903ms`.
  - `POST /api/refresh`: expected 401, actual 401, pass.
  - `GET /api/cron/refresh`: expected 401, actual 401, pass.
- Phase 1 readiness is expected to remain `no` locally because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.
- The temporary local production server was stopped after verification.

## Data Verification

- No live Postgres rows were written.
- No local data refresh was required for this slice.

## Strategy Test Result

- No strategy generation, route math, ROI formula, playbook logic, ranking, backtest calculation, or quant signal calculation changed.

## Production Deployment Verification

- Implementation commit `3898945ced0c6e7511f2dded76db4e8d92a0fcbf` was pushed to `origin/main`.
- Git tag `phase-3-ui-smoke-section-markers-prod` was pushed.
- Manual production deploy command was attempted:
  - `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
- Vercel deployment is externally blocked:
  - `Error: Your Team exceeded our fair use limits and has been blocked.`
- Production deployment listing shows no new deployment for this commit; newest ready production deployment remains about `19h` old at verification time.
- Production alias inspection still points to the previous ready deployment:
  - alias: `https://pot-puce-seven.vercel.app`
  - deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - deployment url: `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
  - created: `Fri Jun 12 2026 22:58:02 GMT+0800`

## Known Risks

- Page section markers are intentionally tied to visible product copy. Intentional UI copy changes should update the smoke marker list in the same change.
- This improves server-rendered HTML verification, but it is still not a full screenshot or overlap detector.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Vercel production deployment may remain blocked by the connected team's fair-use state.

## Next Checkpoint

Continue Phase 3 UI verification with browser screenshot or rendered-layout checks once a browser harness is added, or move to the next product hardening area if smoke evidence stays clean.
