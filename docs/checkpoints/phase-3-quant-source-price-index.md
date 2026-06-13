# Checkpoint: phase-3-quant-source-price-index

## Phase

Phase 3: Quant route runtime hardening.

## Objective

Remove repeated full-market detail lookups from quant cross-source signal generation while preserving source disagreement semantics and full `/quant` research depth.

## Completed Work

- Replaced per-asset `findMarketAssetDetail()` calls inside `crossSourceSignal()` with a one-pass source-price index built from `state.snapshots`.
- Reused the same normalized `asset name + category` grouping semantics used by the market browser.
- Kept quant signal output shape, labels, scores, metrics, and report APIs unchanged.
- Preserved default full-depth `/quant`, CLI, and API behavior.
- Added a regression test proving cross-source disagreement still uses both source prices and reports the expected min, max, and disagreement metric.

## Changed Files

- `docs/checkpoints/phase-3-quant-source-price-index.md`
- `src/lib/quant/signals.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

None.

This is a read-only quant calculation optimization. It does not write Postgres rows or alter schemas.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/quantSignals.test.ts tests/unit/dashboard.test.ts tests/unit/dashboardData.test.ts
npm.cmd run typecheck
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- deploy smoke --url http://127.0.0.1:49186 --timeout-ms 30000 --retry-count 0 --concurrency 1 --format markdown
curl.exe --max-time 30 -s -o NUL -w "dashboard status=%{http_code} ttfb=%{time_starttransfer}s total=%{time_total}s\n" http://127.0.0.1:49186/dashboard
curl.exe --max-time 30 -s -o NUL -w "quant status=%{http_code} ttfb=%{time_starttransfer}s total=%{time_total}s\n" http://127.0.0.1:49186/quant
curl.exe --max-time 30 -s -o NUL -w "api_quant status=%{http_code} ttfb=%{time_starttransfer}s total=%{time_total}s\n" "http://127.0.0.1:49186/api/quant?format=markdown&top=50"
curl.exe --max-time 30 -s -o NUL -w "refresh status=%{http_code} total=%{time_total}s\n" -X POST http://127.0.0.1:49186/api/refresh
```

## Verification Result

- Focused quant/dashboard tests passed: 3 files, 32 tests.
- Typecheck passed.
- Full unit suite passed: 29 files, 253 tests.
- Lint passed.
- Production build passed and still includes `/quant`.
- First `phase verify --include-unit-tests` had transient dry-run exchange pair evidence of `0`; an immediate rerun restored the expected dry-run evidence.
- Final `phase verify --include-unit-tests` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials.
  - passed checks: `15`.
  - warnings: `0`.
  - blocked checks: `3`.
  - local cache freshness passed with age `48` minutes.
  - bounded Phase 1 unit suite passed: 11 files, 166 tests.

## Runtime Measurement

- Local TS runtime after this change:
  - quant report, `assetLimit=120`: `121ms`, `90` signals
  - quant replay, `assetLimit=120`: `191ms`, `12` trades
  - quant report, `assetLimit=60`: `30ms`, `90` signals
  - quant replay, `assetLimit=60`: `114ms`, `12` trades
  - `getDashboardData()`: `933ms`, `90` signals, `12` replay trades
- Previous checkpoint evidence before the index optimization:
  - quant report, `assetLimit=120`: `2787ms`
  - quant replay, `assetLimit=120`: `2629ms`
  - `/quant` local production direct TTFB: `11.400138s`
  - `/quant` smoke: `8787ms`

## UI / Browser Verification

- Local production server was started on port `49186` with a temporary `CRON_SECRET=codex-smoke-secret` so unauthorized refresh probes exercise the 401 path.
- Readiness polling used `/api/sources` to avoid creating overlapping dashboard or quant SSR requests.
- Direct probes returned:
  - `/dashboard`: HTTP `200`, TTFB `1.876107s`, total `1.885890s`
  - `/quant`: HTTP `200`, TTFB `0.750324s`, total `0.770025s`
  - `/api/quant?format=markdown&top=50`: HTTP `200`, TTFB `1.330840s`, total `1.331511s`
  - `POST /api/refresh`: HTTP `401`, total `0.034333s`
- Local production `deploy smoke` against port `49186` with low concurrency returned:
  - smoke ok: `yes`
  - phase 1 ready: `no`
  - `/dashboard`: HTTP 200, pass, `1612ms`
  - `/quant`: HTTP 200, pass, `602ms`
  - `/scanner`: HTTP 200, pass, `1077ms`
  - `/sources`: HTTP 200, pass, `986ms`
  - `/api/quant?format=markdown&top=50`: HTTP 200, pass, `118ms`
  - `/api/quant/backtest?format=markdown&top=20&maxWindows=4`: HTTP 200, pass, `428ms`
  - `POST /api/refresh`: expected 401, actual 401, pass
  - `GET /api/cron/refresh`: expected 401, actual 401, pass
- Phase 1 readiness is expected to remain `no` locally because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## Data Verification

- No live Postgres rows were written.
- Cross-source disagreement still uses all matching source prices for normalized asset name and category.
- Quant report default breadth remains unchanged.

## Strategy Test Result

- No short-term strategy generation, route math, ROI formula, wear calculation, liquidity filter, playbook logic, or scanner/API strategy ranking changed.
- Quant signal formulas and labels did not change; only repeated source-price lookup work was removed.

## Production Deployment Verification

- Implementation commit `9f3cfd005d1f1a2f98fb9ced9324a477482b71a0` was pushed to `origin/main`.
- Git tag `phase-3-quant-source-price-index-prod` was pushed.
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

- Cross-source signal indexing now duplicates the market browser normalization logic locally; if market browser grouping changes, this helper should be updated with it.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Vercel production deployment may remain blocked by the connected team's fair-use state.

## Next Checkpoint

Continue Phase 3 hardening with browser-level layout verification for the now-fast Phase 3 routes, or move remaining heavy research work behind explicit drilldowns if new smoke evidence identifies another hot route.

## Commit Hash

`9f3cfd005d1f1a2f98fb9ced9324a477482b71a0`

## Git Tag

`phase-3-quant-source-price-index-prod`
