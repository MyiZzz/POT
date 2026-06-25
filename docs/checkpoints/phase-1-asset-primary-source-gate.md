# Phase 1 Asset Primary Source Gate

Date: 2026-06-25
Phase: Phase 1
Git tag: `phase-1-asset-primary-source-gate`
Code commit: `4790526e8d3a292dff25e5cd606f5572f501193d`

## Objective

Keep Phase 1 verification from treating asset metadata coverage as ready when persisted asset rows are complete but do not include POE2Scout primary-source rows.

## Completed Work

- Updated `assetCoverageCheck` so asset metadata coverage requires `sourceIds` to include `poe2scout`.
- Preserved the existing metadata completeness checks for canonical identity, source identity, category, icon, metadata, and first/last seen rows.
- Added a regression test proving complete non-primary asset rows are blocked with a POE2Scout restore action item.
- Used parallel read-only agents to confirm this was the smallest current Phase 1 hardening cut and to re-check Vercel blockers.
- Confirmed the existing resume automation `pot-goal-resume-after-network` is active for 06:10 local time after the expected network interruption.

## Changed Files

- `src/lib/ingestion/phase1Verification.ts`
- `tests/unit/phaseVerification.test.ts`

## Database Migrations

- None

## Commands Run

- `npm.cmd test -- tests/unit/phaseVerification.test.ts -t "blocks asset metadata coverage when POE2Scout asset rows are missing"`
- `npm.cmd test -- tests/unit/phaseVerification.test.ts`
- `npm.cmd test`
- `npm.cmd run lint`
- `npm.cmd run typecheck`
- `npm.cmd run build`
- `git diff --check`
- Changed-diff sensitive value scan for the changed files.
- `npm.cmd run cli -- phase verify --refresh-cache --include-unit-tests --format markdown`

## Verification Result

- Focused primary asset coverage gate test passed: 1 test.
- Focused Phase 1 verification test file passed: 41 tests.
- Full test suite passed: 35 files, 446 tests.
- Lint passed.
- Typecheck passed.
- Production build passed.
- `git diff --check` passed.
- Changed-diff sensitive value scan found no likely secrets.
- Phase 1 verifier refreshed active cache and confirmed `asset_metadata_coverage` passes with 1135 asset rows and source ids `poe2scout, poe_ninja`.
- Phase 1 verifier overall remains `ok: no` because remote/local database URLs, local Docker runtime, and protected cron requirements are not configured in this environment.

## Strategy Test Result

- Not a strategy math change.
- This protects downstream strategy scans from treating a non-primary asset catalog as Phase 1-ready.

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

- Continue Phase 1 verification and ingestion hardening while external Vercel and database credentials remain unavailable, or resume deployment recovery after `VERCEL_TOKEN`, `DATABASE_URL`, Vercel project live state, and refresh secrets are fixed.
