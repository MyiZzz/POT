# Phase 1 Cron Persistence Param Normalization

Date: 2026-06-25
Phase: Phase 1
Git tag: `phase-1-cron-persistence-param-normalization`
Code commit: `c20ebccc6c09c20f27106f1057bcdc1196197505`

## Objective

Make the protected cron refresh persistence mode parameter robust while preserving the existing Postgres persistence boundary.

## Completed Work

- Normalized `/api/cron/refresh` `persist` parameter parsing with `trim().toLowerCase()`.
- Preserved `auto`, `required`, and `disabled` persistence behavior.
- Added route coverage proving spaced uppercase `persist=REQUIRED` still enforces required Postgres persistence.

## Changed Files

- `src/app/api/cron/refresh/route.ts`
- `tests/unit/refreshRoutes.test.ts`

## Database Migrations

- None

## Commands Run

- `npm.cmd test -- tests/unit/refreshRoutes.test.ts`
- `npm.cmd run typecheck`
- `git diff --check`
- `npm.cmd run lint`
- `npm.cmd test`
- `npm.cmd run build`
- `npm.cmd --silent run cli -- phase verify --local-only --format json`
- Added-line secret keyword scan for the changed cron route and test file.
- `git ls-files .env.local .env .vercel node_modules .next data/market-state.json data/latest-strategies.json data/latest-backtest.json`

## Verification Result

- Refresh route unit suite passed: 3 tests.
- Typecheck passed.
- Lint passed.
- Full test suite passed: 35 files, 421 tests.
- Production build passed.
- `git diff --check` passed.
- Local phase verifier reported 24 pass, 2 warnings, and 1 blocked check.
- Added-line secret keyword scan found no new secrets.
- Sensitive file check found no tracked local env, Vercel, build, dependency, or cache artifacts.

## Strategy Test Result

- Not applicable; this change only affects protected cron refresh parameter parsing.

## UI/Browser Verification

- Browser verification not run; this is an API parameter parsing change covered by unit tests and production build.

## Known Risks

- Local sync audit remains blocked until Docker and `POT_LOCAL_DATABASE_URL` are configured for the local warehouse.
- Production deployment remains blocked by missing external GitHub/Vercel configuration, especially `VERCEL_TOKEN`.
- Production cron persistence still requires Vercel `CRON_SECRET` or `POE2ARB_REFRESH_SECRET` and `DATABASE_URL`.

## Next Checkpoint

- Resolve GitHub/Vercel deployment secrets, then rerun production deploy and scheduler verification.
