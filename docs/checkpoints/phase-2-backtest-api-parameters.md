# Checkpoint: phase-2-backtest-api-parameters

## Phase

Phase 2: short-term strategy backtest API usability.

## Objective

Make `/api/backtest` tunable from Web API clients by exposing the existing backtest replay controls as bounded query parameters while preserving the existing JSON and Markdown summary behavior.

## Completed Work

- Added bounded query parameter parsing to `/api/backtest`.
- Supported `from`, `to`, `league`, `capitalEx`, `capital`, `scanTop`, `top`, `minRoi`, `minRoiPct`, `minLiquidity`, `maxTradesPerWindow`, and `maxTradesPerType`.
- Passed the parsed parameters into the existing `runBacktest` replay engine.
- Kept the JSON result backwards-compatible by preserving all prior top-level backtest fields.
- Added a `parameters` object to JSON responses so API clients can inspect the effective bounded inputs.
- Prepended Markdown exports with a compact `Backtest Parameters` section.
- Added API regression tests for default JSON/Markdown behavior, tuned replay parameters, Markdown parameter rendering, and out-of-range clamping.

## Changed Files

- `docs/checkpoints/phase-2-backtest-api-parameters.md`
- `src/app/api/backtest/route.ts`
- `tests/unit/backtest.test.ts`

## Database Migrations

None.

This checkpoint only changes read-only API parameter handling and unit tests.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/backtest.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent run build
npm.cmd --silent test
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
git diff --check
npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes
npm.cmd exec --package vercel@54.9.1 -- vercel inspect https://pot-puce-seven.vercel.app
```

## Verification Result

- Focused backtest tests passed: 1 file, 7 tests.
- Typecheck passed.
- Lint passed.
- Production build passed and generated `/api/backtest` and `/backtest`.
- Full unit suite passed: 22 files, 231 tests.
- `git diff --check` passed with only Git line-ending warnings for tracked TypeScript files.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because local cache freshness, remote sync, local sync, and protected cron readiness remain blocked or stale.
  - blocked requirements remain `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and `CRON_SECRET or POE2ARB_REFRESH_SECRET`.
  - bounded Phase 1 unit suite passed: 11 files, 159 tests.

## Data Verification

- No Postgres rows were written.
- No tracked cache or fixture files were changed.
- The backtest API tests execute against fixture data and the existing pure replay engine.

## Strategy Test Result

- No strategy generation, ranking, graph search, ROI formula, wear calculation, liquidity filter, or playbook logic changed.
- The API now exposes the same replay controls already accepted by `runBacktest`.
- Existing no-look-ahead backtest coverage still passes.

## UI / Browser Verification

Not applicable for this checkpoint.

The change is an API route enhancement. Unit tests call the route handler directly, and the production build verified the route compiles.

## Production Deployment Verification

- Implementation commit `d6995337c2245203d46a5f87e9efb83cd7e15b4b` was pushed to `origin/main`.
- Git tag `phase-2-backtest-api-parameters-prod` was pushed.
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

- The `from` and `to` parameters label the replay window through the existing `runBacktest` option contract; they do not add new historical state filtering in this checkpoint.
- Production deployment remains dependent on the connected Vercel account accepting a new deploy.
- `phase verify` remains operationally blocked until production and local warehouse credentials plus protected cron secrets are configured.
- Production deployment remains externally blocked by the Vercel team fair-use limit, so the pushed implementation is not serving from the production alias yet.

## Next Checkpoint

Continue Phase 2 and Reports/API work by adding persisted backtest run evidence or by resolving the external Vercel/Postgres environment blockers.

## Commit Hash

`d6995337c2245203d46a5f87e9efb83cd7e15b4b`

## Git Tag

`phase-2-backtest-api-parameters-prod`
