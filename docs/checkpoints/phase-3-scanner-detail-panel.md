# Checkpoint: phase-3-scanner-detail-panel

## Phase

Phase 3: scanner detail panel and execution evidence.

## Objective

Make `/scanner` include an in-page strategy detail panel with manual playbook, risk breakdown, abort conditions, source evidence, and family benchmark context, matching the Phase 3 scanner requirement.

## Completed Work

- Embedded the existing `StrategyDetail` component into `/scanner`.
- Added `detail=<strategyId>` support so a scanner row can select the strategy shown in the in-page detail panel.
- Defaulted the scanner detail panel to the current top strategy when no `detail` query is provided.
- Added row-level scanner preview links alongside the existing full strategy detail links.
- Reused existing benchmark evidence for the selected strategy family.
- Adjusted the strategy table action column width for two compact icon actions.

## Changed Files

- `docs/checkpoints/phase-3-scanner-detail-panel.md`
- `src/app/globals.css`
- `src/app/scanner/page.tsx`
- `src/components/StrategyTable.tsx`

## Database Migrations

None.

This checkpoint only changes scanner route composition and table actions.

## Commands Run

```bash
npm.cmd --silent run typecheck
npm.cmd --silent test -- tests/unit/dashboard.test.ts tests/unit/strategies.test.ts
npm.cmd --silent test
npm.cmd --silent run lint
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
npm.cmd run start -- --hostname 0.0.0.0 --port 4173
Invoke-WebRequest -UseBasicParsing -Uri http://localhost:4173/scanner -TimeoutSec 30
Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:4173/scanner?detail=<strategy-id>" -TimeoutSec 30
```

## Verification Result

- Targeted dashboard and strategy tests passed: 2 files, 31 tests.
- Full unit suite passed: 22 files, 224 tests.
- Typecheck passed.
- Lint passed after removing generated headless Chrome profile artifacts under `.tmp/chrome-*`.
- Production build passed and generated `/scanner`.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing environment configuration.
  - local cache freshness is still warning because the ignored local cache is stale.
  - bounded Phase 1 unit suite passed: 11 files, 156 tests.

## Data Verification

- No cache files or Postgres rows were written.
- The scanner page still uses the existing dry-run strategy list, route graph audit, and benchmark evidence.

## Strategy Test Result

- Existing strategy tests still pass for scanner strategy families, filtering, shareable params, and API exports.
- Existing dashboard tests still pass for first-screen dashboard summaries used by scanner state.

## UI / Browser Verification

- Restarted local production preview on `http://localhost:4173/`.
- `GET /scanner` returned HTTP 200.
- The default scanner page rendered `#strategy-detail-panel`.
- The default scanner page rendered `manual playbook`, `risk reasons`, and `abort conditions` detail sections.
- The default scanner table rendered both `Preview in scanner` and `Open detail` row actions.
- A selected scanner preview URL, `GET /scanner?detail=flip-greater-exalted-orb-poe2scout-poe2scout`, returned HTTP 200 and rendered:
  - selected strategy id evidence,
  - manual playbook,
  - risk reasons,
  - abort conditions,
  - fee/wear evidence,
  - family benchmark evidence.

## Production Deployment Verification

- Implementation commit `6a1362ae414589236fbeb28acde75515ffd5856d` was pushed to `origin/main`.
- Git tag `phase-3-scanner-detail-panel-prod` was pushed.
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

- The scanner detail panel defaults to the first ranked strategy when `detail` is absent or stale.
- `detail` selection is scoped to the current scan result; a stale strategy id falls back to the current top strategy.
- Production Vercel deployment is still expected to remain externally blocked until the current team/account fair-use issue is resolved.

## Next Checkpoint

Continue tightening Phase 3 scanner usability, market browser coverage, or resolve the external Vercel/Postgres environment blockers.

## Commit Hash

`6a1362ae414589236fbeb28acde75515ffd5856d`

## Git Tag

`phase-3-scanner-detail-panel-prod`
