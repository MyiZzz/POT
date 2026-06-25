# Phase 1 Deploy Workflow Verification Gate

Date: 2026-06-25
Phase: Phase 1
Git tag: `phase-1-deploy-workflow-verification-gate`
Code commit: `574b69ebb8cd97931b0799dc1e3fff01a753ac0b`

## Objective

Make the GitHub Actions production deploy workflow run base verification before failing on missing Vercel deployment credentials.

## Completed Work

- Moved checkout, dependency install, typecheck, lint, test, and production build before the Vercel deployment configuration check.
- Added `npm run build` to the production deploy workflow's pre-deploy verification path.
- Preserved the existing Vercel secret gate and prebuilt deployment flow.
- Updated the workflow guard test to assert `npm run build` exists and runs before `Check Vercel deployment configuration`.
- Used a read-only explorer agent to identify the next data-quality candidate, which is deferred to the next checkpoint.

## Changed Files

- `.github/workflows/deploy-vercel.yml`
- `tests/unit/vercelConfig.test.ts`

## Database Migrations

- None

## Commands Run

- `npm.cmd test -- tests/unit/vercelConfig.test.ts`
- `npm.cmd test`
- `npm.cmd run lint`
- `npm.cmd run typecheck`
- `npm.cmd run build`
- `npm.cmd run cli -- phase verify --include-unit-tests --include-scheduler --include-env --include-failure-log --format markdown`
- `git diff --check`
- Changed-diff sensitive value scan for the changed files.

## Verification Result

- Focused Vercel workflow guard test passed: 6 tests.
- Full test suite passed: 35 files, 456 tests.
- Lint passed.
- Typecheck passed.
- Production build passed.
- Phase 1 verifier returned `ok: no` with 27 passed, 1 warning, and 6 blocked checks.
- Phase 1 verifier preserved current external blockers while local base verification remained green.
- `git diff --check` passed.
- Changed-diff sensitive value scan found no likely secrets.

## Strategy Test Result

- Not a strategy math change.
- This improves checkpoint and deployment confidence by ensuring CI still runs the base verification suite even before Vercel credentials are available.

## UI/Browser Verification

- Browser verification not run; this is a CI workflow hardening change covered by unit tests, local build, and the next pushed GitHub Actions run.

## Known Risks

- Production deployment remains blocked by missing GitHub secret `VERCEL_TOKEN`; Vercel deployment will not start until that external secret exists.
- Vercel project metadata still reports `live: false` and the public deployment URL returns HTTP 402 `Payment Required`.
- The refresh workflow remains blocked by Vercel HTTP 402 `DEPLOYMENT_DISABLED`, which is external project/account state.
- Remote warehouse verification remains blocked because `DATABASE_URL` is not configured.
- Local warehouse verification remains blocked because `POT_LOCAL_DATABASE_URL` and Docker runtime are not available in this environment.
- Protected hourly cron readiness remains blocked by missing `CRON_SECRET` or `POE2ARB_REFRESH_SECRET`, plus missing `DATABASE_URL`.

## Next Checkpoint

- Harden daily market stat row generation against untrusted cached JSON history quantities by normalizing `point.quantity` before volume aggregation.
