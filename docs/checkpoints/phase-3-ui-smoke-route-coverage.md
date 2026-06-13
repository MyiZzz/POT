# Checkpoint: phase-3-ui-smoke-route-coverage

## Phase

Phase 3: UI verification hardening.

## Objective

Make the existing `deploy smoke` verifier cover the Phase 3 page routes required by `goal.md`, not only API endpoints and the home page.

## Completed Work

- Added page route smoke checks for:
  - `/dashboard`
  - `/scanner`
  - `/market`
  - `/market/[assetId]`
  - `/quant`
  - `/backtest`
  - `/sources`
- Reused the existing dynamic asset discovery from `/api/market` so the smoke test probes a real asset detail page instead of a hard-coded or stale id.
- Kept API and protected refresh endpoint smoke checks unchanged.
- Added unit coverage proving the page routes appear in the smoke report and that missing market asset keys fail the dynamic detail check instead of silently skipping it.

## Changed Files

- `docs/checkpoints/phase-3-ui-smoke-route-coverage.md`
- `src/lib/ingestion/productionSmoke.ts`
- `tests/unit/productionSmoke.test.ts`

## Database Migrations

None.

This is a read-only verification change. It does not write Postgres rows or alter schemas.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/productionSmoke.test.ts
npm.cmd --silent test
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent run build
git diff --check
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
npm.cmd --silent run cli -- deploy smoke --url http://127.0.0.1:49179 --timeout-ms 30000 --retry-count 0 --concurrency 1 --format markdown
```

## Verification Result

- Focused production smoke tests passed: 1 file, 11 tests.
- Full unit suite passed: 26 files, 246 tests.
- Typecheck passed.
- Lint passed.
- Production build passed.
- `git diff --check` passed with only Git line-ending warnings for touched TypeScript files.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials.
  - passed checks: `15`.
  - warnings: `0`.
  - blocked checks: `3`.
  - local cache freshness passed with age `38` minutes.
  - bounded Phase 1 unit suite passed: 11 files, 166 tests.

## UI / Browser Verification

- Local production server was started with `CRON_SECRET=local-smoke-secret npm.cmd run start -- --hostname 0.0.0.0 --port 49179`.
- `deploy smoke` against the local production server returned:
  - smoke ok: `yes`
  - phase 1 ready: `no`
- Phase 1 readiness is expected to remain `no` locally because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.
- Page route probe evidence from the smoke report:
  - `/dashboard`: HTTP 200, pass, `5316ms`
  - `/scanner`: HTTP 200, pass, `6052ms`
  - `/market`: HTTP 200, pass
  - `/market/poe2scout%3Adivine`: HTTP 200, pass
  - `/quant`: HTTP 200, pass, `8173ms`
  - `/backtest`: HTTP 200, pass, `2142ms`
  - `/sources`: HTTP 200, pass, `1495ms`
- Protected refresh endpoint evidence from the same smoke run:
  - `POST /api/refresh`: expected 401, actual 401, pass
  - `GET /api/cron/refresh`: expected 401, actual 401, pass

## Data Verification

- No live Postgres rows were written.
- The dynamic asset detail smoke uses a real `assetKey` from `/api/market`.
- If `/api/market` cannot provide an asset key, the smoke report now marks `/market/[assetId]` as failed.

## Strategy Test Result

- No strategy generation, route math, ROI formula, playbook logic, backtest ranking, or quant signal calculation changed.

## Production Deployment Verification

- Implementation commit `00305e475487538550b026c8c8cfa7adb69b8e87` was pushed to `origin/main`.
- Git tag `phase-3-ui-smoke-route-coverage-prod` was pushed.
- Manual production deploy command was attempted:
  - `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
- Vercel deployment is externally blocked:
  - `Error: Your Team exceeded our fair use limits and has been blocked.`
- Production alias inspection still points to the previous ready deployment:
  - alias: `https://pot-puce-seven.vercel.app`
  - deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - deployment url: `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
  - created: `Fri Jun 12 2026 22:58:02 GMT+0800`

## Known Risks

- Page route smoke checks verify HTTP load status. They do not replace full visual regression or layout-overlap checks.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and `CRON_SECRET or POE2ARB_REFRESH_SECRET`.
- Vercel production deployment may remain blocked by the connected team's fair-use state.

## Next Checkpoint

Continue Phase 3 hardening by reducing `/dashboard`, `/scanner`, and `/quant` first-byte times further, or add visual/layout assertions for the Phase 3 pages once a browser-based smoke runner is available.

## Commit Hash

`00305e475487538550b026c8c8cfa7adb69b8e87`

## Git Tag

`phase-3-ui-smoke-route-coverage-prod`
