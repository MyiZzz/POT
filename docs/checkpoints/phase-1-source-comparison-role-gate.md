# Phase 1 Source Comparison Role Gate

Date: 2026-06-25
Phase: Phase 1
Git tag: `phase-1-source-comparison-role-gate`
Code commit: `72c655f833eb3e7d2812b7d41cb140f209be8c69`

## Objective

Keep Phase 1 secondary source comparison evidence from passing when the primary and secondary source roles are swapped.

## Completed Work

- Updated `sourceComparisonCoverageCheck` so primary comparison evidence must come from `poe2scout`.
- Updated secondary comparison evidence so pass status also requires `poe_ninja` as the secondary source.
- Added a regression test proving swapped source roles block the secondary comparison check even when row counts and health look usable.

## Changed Files

- `src/lib/ingestion/phase1Verification.ts`
- `tests/unit/phaseVerification.test.ts`

## Database Migrations

- None

## Commands Run

- `npm.cmd test -- tests/unit/phaseVerification.test.ts -t "blocks secondary source comparison when source roles are swapped"`
- `npm.cmd test -- tests/unit/phaseVerification.test.ts`
- `npm.cmd test`
- `npm.cmd run lint`
- `npm.cmd run typecheck`
- `npm.cmd run build`
- `git diff --check`
- Changed-diff sensitive value scan for the changed files.
- `npm.cmd run cli -- phase verify --refresh-cache --include-unit-tests --format markdown`

## Verification Result

- Focused source role regression test passed: 1 test.
- Focused Phase 1 verification test file passed: 48 tests.
- Full test suite passed: 35 files, 453 tests.
- Lint passed.
- Typecheck passed.
- Production build passed.
- `git diff --check` passed.
- Changed-diff sensitive value scan found no likely secrets.
- Phase 1 verifier refreshed active cache and confirmed live `secondary_source_comparison` still passes with `poe2scout` primary snapshots and `poe_ninja` secondary overlap.
- Phase 1 verifier overall remains `ok: no` because remote/local database URLs and protected cron secrets are not configured in this environment.

## Strategy Test Result

- Not a strategy math change.
- This prevents source-role drift from making source disagreement and strategy readiness evidence look stronger than it is.

## UI/Browser Verification

- Browser verification not run; this is a Phase 1 verifier boundary change covered by unit tests and production build.

## Known Risks

- Remote warehouse verification remains blocked because `DATABASE_URL` is not configured.
- Local warehouse verification remains blocked because `POT_LOCAL_DATABASE_URL` and Docker runtime are not available in this environment.
- Protected hourly cron readiness remains blocked by missing `CRON_SECRET` or `POE2ARB_REFRESH_SECRET`, plus missing `DATABASE_URL`.
- Production deployment remains blocked by missing GitHub secret `VERCEL_TOKEN`; Vercel deployment will not start until that external secret exists.
- Vercel project metadata still reports `live: false`; the latest production deployment is older than this checkpoint.
- The refresh workflow remains blocked by Vercel HTTP 402 `DEPLOYMENT_DISABLED`, which is external project/account state.

## Next Checkpoint

- Continue Phase 1 verifier and ingestion hardening while external Vercel and database credentials remain unavailable, or resume deployment recovery after `VERCEL_TOKEN`, `DATABASE_URL`, Vercel project live state, and refresh secrets are fixed.
