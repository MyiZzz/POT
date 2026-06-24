# Phase 2 Quant Backtest API Param Bounds

Date: 2026-06-25
Phase: Phase 2
Git tag: `phase-2-quant-backtest-api-param-bounds`
Code commit: `c1eea758c632ded5f064062f7ff3818be2f36ff2`

## Objective

Keep the quant backtest API from passing nonsensical numeric query parameters into long-term signal replay.

## Completed Work

- Added local integer bounds for `/api/quant/backtest` numeric query parameters:
  - `top`: `1..300`, default `80`
  - `horizonHours`: `1..168`, default `1`
  - `maxWindows`: `2..120`, default `12`
- Reused the existing `MAX_QUANT_VIEW_TOP` cap instead of introducing a second top limit.
- Preserved `/api/quant` behavior because `parseQuantSignalFilters` already clamps its `top` parameter.
- Added route-level regression coverage for oversized values, invalid values, lower bounds, and fractional input.
- Used read-only parallel agents to confirm the patch shape and to re-check the Vercel blocker.

## Changed Files

- `src/app/api/quant/backtest/route.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

- None

## Commands Run

- `npm.cmd test -- --run tests/unit/quantSignals.test.ts`
- `npm.cmd test`
- `npm.cmd run lint`
- `npm.cmd run typecheck`
- `npm.cmd run build`
- `git diff --check`
- Changed-diff sensitive value scan for the changed files.
- `gh run view 28130608228 --log-failed`
- `npm.cmd exec --yes --package vercel@54.9.1 -- vercel deploy --prod --yes`

## Verification Result

- Focused quant signal test file passed: 38 tests.
- Full test suite passed: 35 files, 436 tests.
- Lint passed.
- Typecheck passed.
- Production build passed.
- `git diff --check` passed.
- Changed-diff sensitive value scan found no real secrets.
- Vercel GitHub Actions deployment did not start because `VERCEL_TOKEN` is missing from repository secrets.
- Direct Vercel CLI deploy did not create a deployment because the CLI could not establish a TLS connection to Vercel OpenID configuration.

## Strategy Test Result

- Not a short-term strategy math change.
- The quant backtest API now clamps route inputs before calling `runQuantSignalBacktest`, preventing oversized replay windows and signal slices at the API trust boundary.

## UI/Browser Verification

- Browser verification not run; this is an API parameter-boundary change covered by route-level unit tests and production build.

## Known Risks

- The already-pushed tag was created on the implementation commit before this checkpoint document repair.
- Production deployment remains blocked by missing GitHub secret `VERCEL_TOKEN`; Vercel deployment will not start until that external secret exists.
- Vercel project metadata still reports `live: false`; the latest production deployment is older than this checkpoint.
- The refresh workflow remains blocked by Vercel HTTP 402 `DEPLOYMENT_DISABLED`, which is external project/account state.

## Next Checkpoint

- Continue Phase 2 API/strategy hardening, or return to Phase 1 production/Vercel recovery after `VERCEL_TOKEN` and Vercel project account status are fixed.
