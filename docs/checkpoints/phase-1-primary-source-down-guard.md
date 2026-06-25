# Phase 1 Primary Source Down Guard

Date: 2026-06-25
Phase: Phase 1
Git tag: `phase-1-primary-source-down-guard`
Code commit: `ef709d40e9bff114d74997e452544e9d27ddc097`

## Objective

Keep Phase 1 verification from treating source validation as usable when the POE2Scout primary source row exists but is explicitly down or disabled.

## Completed Work

- Updated `sourceValidationCheck` to block when `poe2scout` is `down` or `disabled`.
- Preserved warning behavior for non-primary sources that are down.
- Preserved degraded-source handling for cases where POE2Scout is degraded but dry-run evidence remains usable.
- Added a regression test proving a down primary source blocks source validation.
- Used parallel read-only agents to re-check Vercel blockers and Phase 1 hardening direction.

## Changed Files

- `src/lib/ingestion/phase1Verification.ts`
- `tests/unit/phaseVerification.test.ts`

## Database Migrations

- None

## Commands Run

- `npm.cmd test -- tests/unit/phaseVerification.test.ts -t "blocks source validation when primary source is down"`
- `npm.cmd test -- tests/unit/phaseVerification.test.ts`
- `npm.cmd test`
- `npm.cmd run lint`
- `npm.cmd run typecheck`
- `npm.cmd run build`
- `git diff --check`
- `npm.cmd run cli -- phase verify --refresh-cache --include-unit-tests --format markdown`
- Changed-diff sensitive value scan for the changed files.
- `gh run list --limit 8`
- Vercel deployment blocker re-check through a read-only agent.

## Verification Result

- Focused primary-source down test passed: 1 test.
- Focused Phase 1 verification test file passed: 39 tests.
- Full test suite passed: 35 files, 444 tests.
- Lint passed.
- Typecheck passed after running sequentially.
- Production build passed.
- `git diff --check` passed.
- Phase 1 verifier with cache refresh and bounded unit suite passed all local checks that do not require external credentials.
- Changed-diff sensitive value scan found no likely secrets.
- An initial parallel run of `npm.cmd run typecheck` and `npm.cmd run build` caused a transient `.next/types` generation race; sequential `typecheck` and `build` both passed.
- Latest Vercel GitHub Actions deployment still does not start because `VERCEL_TOKEN` is missing from repository secrets.
- Vercel project metadata still reports `live: false`; the latest production deployment is older than this checkpoint.
- Vercel production URLs still return HTTP 402 `DEPLOYMENT_DISABLED`.

## Strategy Test Result

- Not a strategy math change.
- This protects Phase 1 source evidence before downstream strategy scans trust POE2Scout-derived market data.

## UI/Browser Verification

- Browser verification not run; this is a Phase 1 verifier boundary change covered by unit tests and production build.

## Known Risks

- Source validation now blocks if `poe2scout` is down or disabled.
- Remote warehouse verification remains blocked because `DATABASE_URL` is not configured.
- Local warehouse verification remains blocked because `POT_LOCAL_DATABASE_URL` and Docker runtime are not available in this environment.
- Production deployment remains blocked by missing GitHub secret `VERCEL_TOKEN`; Vercel deployment will not start until that external secret exists.
- Vercel project metadata still reports `live: false`; the latest production deployment is older than this checkpoint.
- The refresh workflow remains blocked by Vercel HTTP 402 `DEPLOYMENT_DISABLED`, which is external project/account state.

## Next Checkpoint

- Continue Phase 1 verification and ingestion hardening while external Vercel and database credentials remain unavailable, or resume deployment recovery after `VERCEL_TOKEN`, `DATABASE_URL`, Vercel project live state, and refresh secrets are fixed.
