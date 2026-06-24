# Phase 2 Benchmark API Param Bounds

Date: 2026-06-25
Phase: Phase 2
Git tag: `phase-2-benchmark-api-param-bounds`
Code commit: `daa0881c20b7a783aaecf422793bd51e5eb021ca`

## Objective

Keep the strategy benchmark API from passing nonsensical numeric query parameters into benchmark and backtest evidence generation.

## Completed Work

- Added local bounds for `/api/strategies/benchmark` numeric query parameters:
  - `minRoi`: `0..5`
  - `minLiquidity`: `0..100`
  - `capitalEx`: `1..1_000_000`
  - `backtestMaxTrades`: `1..50`
  - `backtestMaxPerType`: `1..10`
  - `minPersistenceWindows`: `1..50`
- Kept existing `top` and `pool` parsing through the shared scanner helpers.
- Added shared upper bounds for graph caps:
  - `graphMaxEdges`: `1..500`
  - `graphMaxOutgoing`: `1..50`
- Added API regression coverage proving out-of-range benchmark params produce the same report shape as the equivalent clamped request.
- Added scanner filter coverage for graph cap lower and upper bounds.
- Used read-only parallel agents to confirm the patch shape and to re-check the Vercel blocker.

## Changed Files

- `src/app/api/strategies/benchmark/route.ts`
- `src/lib/strategies/strategyFilters.ts`
- `tests/unit/strategies.test.ts`
- `tests/unit/strategyFilters.test.ts`

## Database Migrations

- None

## Commands Run

- `npm.cmd test -- tests/unit/strategies.test.ts -t "strategy benchmark"`
- `npm.cmd test -- tests/unit/strategies.test.ts tests/unit/strategyFilters.test.ts -t "bounds strategy benchmark API numeric parameters|graph caps|scanner result limits"`
- `git diff --check`
- `npm.cmd run typecheck`
- `npm.cmd run lint`
- `npm.cmd test`
- `npm.cmd run build`
- Changed-file secret keyword scan for the changed files.
- `git ls-files .env.local .env .vercel node_modules .next data/market-state.json data/latest-strategies.json data/latest-backtest.json`

## Verification Result

- Focused benchmark API and graph cap tests passed: 2 files, 5 tests.
- Full test suite passed: 35 files, 435 tests.
- `git diff --check` passed.
- Typecheck passed.
- Lint passed.
- Production build passed.
- Changed-file secret keyword scan found no real secrets.
- Sensitive file check found no tracked local env, Vercel, build, dependency, or cache artifacts.

## Strategy Test Result

- Strategy benchmark API now clamps invalid benchmark/backtest numeric params instead of forwarding negative, zero, or unbounded values into benchmark evidence generation.
- Out-of-range benchmark API input was verified against the equivalent clamped request and returned matching family/candidate evidence.

## UI/Browser Verification

- Browser verification not run; this is an API parameter-boundary change covered by route-level unit tests and production build.

## Known Risks

- This checkpoint bounds numeric inputs but does not expose the effective clamped parameter values as first-class JSON metadata.
- Production deployment remains blocked by missing GitHub secret `VERCEL_TOKEN`; Vercel deployment will not start until that external secret exists.
- The refresh workflow is also failing against production with Vercel HTTP 402 `DEPLOYMENT_DISABLED`, which is an external project/account state.

## Next Checkpoint

- Continue Phase 2 strategy/API hardening, or return to Phase 1 verifier/local warehouse evidence while the external Vercel secret, Vercel project state, and local Postgres prerequisites are resolved.
