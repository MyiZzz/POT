# Checkpoint: phase-3-ui-smoke-failure-diagnostics

## Phase

Phase 3: deployment smoke quality hardening.

## Objective

Make production smoke failures actionable by reporting the exact failed HTTP status, content type, or missing body marker instead of only returning a body preview.

## Completed Work

- Added an endpoint failure message builder for production smoke probes.
- Reports now identify:
  - wrong HTTP status,
  - missing or wrong expected content type,
  - exact missing body marker strings.
- Kept the existing public smoke report shape by using the existing `errorMessage` field.
- Kept passing endpoint rows unchanged.
- Added regression assertions for:
  - a blank dashboard shell missing all expected page markers,
  - a quant page missing one required section marker,
  - an ingestion Markdown response with both wrong content type and missing report marker.

## Changed Files

- `docs/checkpoints/phase-3-ui-smoke-failure-diagnostics.md`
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
npm.cmd run cli -- deploy smoke --url http://127.0.0.1:49189 --concurrency 1 --retry-count 1 --retry-delay-ms 250
```

## Verification Result

- Focused production smoke tests passed: 1 file, 13 tests.
- Typecheck passed.
- Full unit suite passed: 29 files, 255 tests.
- Lint passed with zero warnings.
- Production build passed.
- `phase verify --include-unit-tests` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials.
  - passed checks: `15`.
  - warnings: `0`.
  - blocked checks: `3`.
  - local cache freshness passed with age `29` minutes.
  - bounded Phase 1 unit suite passed: 11 files, 168 tests.

## UI / Browser Verification

- Local production server was started on port `49189` with a temporary `CRON_SECRET=local-smoke-secret`.
- Readiness polling used `/api/sources`.
- Local production `deploy smoke` returned:
  - smoke ok: `yes`.
  - phase 1 ready: `no`.
  - `/`: HTTP 200, `text/html; charset=utf-8`, pass, `2111ms`.
  - `/dashboard`: HTTP 200, `text/html; charset=utf-8`, pass, `1213ms`.
  - `/scanner`: HTTP 200, `text/html; charset=utf-8`, pass, `1036ms`.
  - `/market`: HTTP 200, `text/html; charset=utf-8`, pass, `467ms`.
  - `/quant`: HTTP 200, `text/html; charset=utf-8`, pass, `625ms`.
  - `/backtest`: HTTP 200, `text/html; charset=utf-8`, pass, `352ms`.
  - `/sources`: HTTP 200, `text/html; charset=utf-8`, pass, `1019ms`.
  - dynamic market asset page `/market/poe2scout%3Aunique-14035`: HTTP 200, `text/html; charset=utf-8`, pass, `1231ms`.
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

- Implementation commit `2051c1bbb492bc959c5b0cab56cb5dada60c5359` was pushed to `origin/main`.
- Git tag `phase-3-ui-smoke-failure-diagnostics-prod` was pushed.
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

- The failure message reports exact expected marker text. Intentional UI copy changes should update smoke markers and tests together.
- This makes deployment smoke easier to debug, but it still does not replace browser screenshot or layout-overlap verification.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Vercel production deployment may remain blocked by the connected team's fair-use state.

## Next Checkpoint

Continue Phase 3 UI verification with browser screenshot or rendered-layout checks once a browser harness is added, or move to the next product hardening area if smoke evidence stays clean.
