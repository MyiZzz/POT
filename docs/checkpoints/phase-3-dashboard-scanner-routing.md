# Checkpoint: phase-3-dashboard-scanner-routing

## Phase

Phase 3: dashboard and scanner route semantics.

## Objective

Make the first screen behave as the dashboard while preserving `/scanner` as a focused short-term strategy scanner page with filters, route graph evidence, and strategy detail links.

## Completed Work

- Added `dashboard` as a first-class `AppChrome` active state.
- Updated the sidebar brand from Scanner to Console.
- Added a Dashboard nav item pointing at the root dashboard.
- Moved the Scanner nav item to `/scanner`.
- Updated the root page header and active state to Dashboard.
- Replaced the `/scanner` re-export with a focused scanner page that shows scanner KPIs, route graph audit evidence, and the filtered `StrategyTable`.
- Updated the market page back-link to point to Dashboard rather than Scanner.

## Changed Files

- `docs/checkpoints/phase-3-dashboard-scanner-routing.md`
- `src/app/market/page.tsx`
- `src/app/page.tsx`
- `src/app/scanner/page.tsx`
- `src/components/AppChrome.tsx`

## Database Migrations

None.

This checkpoint only changes route presentation and navigation semantics.

## Commands Run

```bash
npm.cmd --silent run typecheck
npm.cmd --silent test -- tests/unit/dashboard.test.ts tests/unit/strategies.test.ts
npm.cmd --silent test
npm.cmd --silent run lint
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
npm.cmd run start -- --hostname 0.0.0.0 --port 4173
Invoke-WebRequest -UseBasicParsing -Uri http://localhost:4173/ -TimeoutSec 30
Invoke-WebRequest -UseBasicParsing -Uri http://localhost:4173/dashboard -TimeoutSec 30
Invoke-WebRequest -UseBasicParsing -Uri http://localhost:4173/scanner -TimeoutSec 30
```

## Verification Result

- Targeted dashboard and strategy tests passed: 2 files, 31 tests.
- Full unit suite passed: 22 files, 224 tests.
- Typecheck passed.
- Lint passed.
- Production build passed and generated `/`, `/dashboard`, and `/scanner`.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing environment configuration.
  - local cache freshness is still warning because the ignored local cache is stale.
  - bounded Phase 1 unit suite passed: 11 files, 156 tests.

## Data Verification

- No cache files or Postgres rows were written.
- The scanner page reuses existing dry-run strategy, route graph audit, and dashboard market-state data paths.

## Strategy Test Result

- Existing strategy scanner tests still pass for strategy family generation, filtering, shareable params, and API exports.
- The `/scanner` page now directly renders `StrategyTable`, including ROI, risk, liquidity, type, source, family, and freshness filters.

## UI / Browser Verification

- Restarted local production preview on `http://localhost:4173/`.
- `GET /` returned HTTP 200 with `<h1>Dashboard</h1>` and Dashboard nav active.
- `GET /dashboard` returned HTTP 200 with `<h1>Dashboard</h1>` and Dashboard nav active.
- `GET /scanner` returned HTTP 200 with `<h1>Market Scanner</h1>` and Scanner nav active.
- `/scanner` rendered scanner filter inputs for `minRoiPct`, `sourceId`, and `freshness`, plus route graph audit evidence.

## Production Deployment Verification

- Implementation commit `3cd40947cd9e998cd934eba9d2fa911a74c8d24e` was pushed to `origin/main`.
- Git tag `phase-3-dashboard-scanner-routing-prod` was pushed.
- Manual production deploy command was attempted:
  - `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
- Vercel deployment is externally blocked:
  - `reason: deploy_failed`
  - `Error: Your Team exceeded our fair use limits and has been blocked.`
  - `Learn More: http://vercel.link/fair-use`
- Production alias inspection still points to the previous ready deployment:
  - alias: `https://pot-puce-seven.vercel.app`
  - deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - deployment url: `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
  - created: `Fri Jun 12 2026 22:58:02 GMT+0800`

## Known Risks

- The dashboard still includes the strategy table because short-term Top opportunities are part of the dashboard requirement; `/scanner` is now the focused scanner route.
- Headless Chrome did not produce screenshot files in this run, so UI browser verification is based on production preview HTML and route status checks.
- Production Vercel deployment is still expected to remain externally blocked until the current team/account fair-use issue is resolved.

## Next Checkpoint

Continue tightening Phase 3 UI route coverage or resolve the external Vercel/Postgres environment blockers.

## Commit Hash

`3cd40947cd9e998cd934eba9d2fa911a74c8d24e`

## Git Tag

`phase-3-dashboard-scanner-routing-prod`
