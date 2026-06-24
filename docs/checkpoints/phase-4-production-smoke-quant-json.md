# Phase 4 Production Smoke Quant JSON

Date: 2026-06-25
Phase: Phase 4
Git tag: `phase-4-production-smoke-quant-json`
Code commit: `e9e215dadf97be04120d50a67447a654ec6d62ba`

## Objective

Make production smoke verification cover the default JSON quant signal and quant backtest APIs, not only their Markdown and CSV exports.

## Completed Work

- Added `/api/quant?top=50` as a production smoke endpoint with JSON content-type and `signals` body marker checks.
- Added `/api/quant/backtest?top=20&maxWindows=4` as a production smoke endpoint with JSON content-type and `trades` body marker checks.
- Kept existing quant Markdown and CSV smoke checks unchanged.
- Updated production smoke test fixtures, endpoint assertions, and Markdown report assertions for the new default JSON endpoints.

## Changed Files

- `src/lib/ingestion/productionSmoke.ts`
- `tests/unit/productionSmoke.test.ts`

## Database Migrations

- None

## Commands Run

- `npm.cmd test -- tests/unit/productionSmoke.test.ts -t "proves deployed endpoints"`
- `npm.cmd test -- tests/unit/productionSmoke.test.ts`
- `npm.cmd run typecheck`
- `git diff --check`
- `npm.cmd run lint`
- `npm.cmd run build`
- `npm.cmd test`
- `npm.cmd --silent run cli -- phase verify --local-only --format json`
- Added-line secret keyword scan for the changed production smoke files.
- `git ls-files .env.local .env .vercel node_modules .next data/market-state.json data/latest-strategies.json data/latest-backtest.json`

## Verification Result

- Focused production smoke regression passed: 1 file, 1 test, 13 skipped.
- Production smoke suite passed: 1 file, 14 tests.
- Typecheck passed.
- Lint passed.
- Production build passed.
- `git diff --check` passed.
- Full test suite passed: 35 files, 427 tests.
- Local phase verifier reported 24 pass, 2 warnings, and 1 blocked check.
- Added-line secret keyword scan found no new secrets.
- Sensitive file check found no tracked local env, Vercel, build, dependency, or cache artifacts.

## Strategy Test Result

- Not applicable; this change affects deployment smoke coverage for API endpoints.

## UI/Browser Verification

- Browser verification not run; this is production smoke coverage for API endpoints and is covered by unit tests plus production build.

## Known Risks

- Local runtime readiness remains warning because Docker CLI is not installed on this machine.
- Local sync audit remains blocked until Docker/local Postgres and `POT_LOCAL_DATABASE_URL` are configured.
- Production deployment remains blocked by missing GitHub secret `VERCEL_TOKEN`; Vercel deployment will not start until that external secret exists.

## Next Checkpoint

- Continue tightening production smoke/API verification while external Vercel and local Postgres prerequisites are configured.
