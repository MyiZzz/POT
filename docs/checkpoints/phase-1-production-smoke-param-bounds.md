# Phase 1 Production Smoke Param Bounds

Date: 2026-06-25
Phase: Phase 1
Git tag: `phase-1-production-smoke-param-bounds`
Code commit: `dd1d9b5b7e306ea7a311c26b1dcb81deaa98f8f0`

## Objective

Keep production smoke verification from turning bad CLI/options input into excessive retries, wait time, or concurrent probes against the production deployment.

## Completed Work

- Added local bounds for `runProductionSmoke` runtime options:
  - `retryCount`: `0..5`, default `2`
  - `retryDelayMs`: `0..10_000`, default `750`
  - `concurrency`: `1..8`, default `2`
- Reused the existing production smoke option flow and `normalizedConcurrency` pattern.
- Normalized retry count and retry delay once at the smoke entrypoint, then passed the bounded values into all endpoint probe groups.
- Added route-level production smoke coverage proving oversized retry/concurrency input is capped.

## Changed Files

- `src/lib/ingestion/productionSmoke.ts`
- `tests/unit/productionSmoke.test.ts`

## Database Migrations

- None

## Commands Run

- `npm.cmd test -- tests/unit/productionSmoke.test.ts -t "bounds"`
- `npm.cmd test -- tests/unit/productionSmoke.test.ts`
- `npm.cmd test`
- `npm.cmd run lint`
- `npm.cmd run typecheck`
- `npm.cmd run build`
- `git diff --check`
- Changed-diff sensitive value scan for the changed files.
- `gh run view 28131049647 --log-failed`

## Verification Result

- Focused production smoke bounds tests passed: 2 tests.
- Production smoke test file passed: 16 tests.
- Full test suite passed: 35 files, 437 tests.
- Lint passed.
- Typecheck passed.
- Production build passed.
- `git diff --check` passed.
- Changed-diff sensitive value scan found no real secrets.
- Latest Vercel GitHub Actions deployment still did not start because `VERCEL_TOKEN` is missing from repository secrets.

## Strategy Test Result

- Not a strategy math change.
- This protects Phase 1 production verification from accidental over-retry or over-concurrency while Vercel deployment recovery remains externally blocked.

## UI/Browser Verification

- Browser verification not run; this is a production smoke verifier option-boundary change covered by unit tests and production build.

## Known Risks

- The cap values are intentionally conservative for this private verification workflow. Raise them only if production smoke evidence shows the deployment needs more concurrency or retries.
- Production deployment remains blocked by missing GitHub secret `VERCEL_TOKEN`; Vercel deployment will not start until that external secret exists.
- Vercel project metadata still reports `live: false`; the latest production deployment is older than this checkpoint.
- The refresh workflow remains blocked by Vercel HTTP 402 `DEPLOYMENT_DISABLED`, which is external project/account state.

## Next Checkpoint

- Continue production/Vercel recovery once `VERCEL_TOKEN` and Vercel project status are fixed, or continue Phase 1/2 trust-boundary hardening while external deployment remains blocked.
