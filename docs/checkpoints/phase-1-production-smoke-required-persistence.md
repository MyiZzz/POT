# Phase 1 Production Smoke Required Persistence

Date: 2026-06-25
Phase: Phase 1
Git tag: `phase-1-production-smoke-required-persistence`
Code commit: `ccba92957c343e8aa53dbc3505fad0ee1bf59bad`

## Objective

Make deploy smoke able to verify the authenticated production cron refresh path with Postgres persistence required, not only the safer cache-only refresh path.

## Completed Work

- Added a `persist` option to `runProductionCacheRefresh`, defaulting to `disabled` to preserve existing behavior.
- Added `--refresh-persist disabled|required` to `deploy smoke`.
- Kept the refresh secret redaction behavior unchanged.
- Added tests for direct required-persistence refresh smoke and CLI parsing before any refresh credential is sent.
- Used two explorer agents to compare independent next-step candidates, then implemented the smaller deploy-smoke persistence gap.

## Changed Files

- `src/lib/ingestion/productionSmoke.ts`
- `src/cli/index.ts`
- `tests/unit/productionSmoke.test.ts`
- `tests/unit/cli.test.ts`

## Database Migrations

- None

## Commands Run

- `npm.cmd test -- tests/unit/productionSmoke.test.ts -t "production cache refresh"`
- `npm.cmd run typecheck`
- `npm.cmd test -- tests/unit/productionSmoke.test.ts`
- `npm.cmd test -- tests/unit/cli.test.ts -t "deploy smoke refresh persistence|documents source health"`
- `git diff --check`
- `npm.cmd run lint`
- `npm.cmd run build`
- `npm.cmd test`
- `npm.cmd --silent run cli -- phase verify --local-only --format json`
- Added-line secret keyword scan for the changed files, including a second pass excluding fixed test placeholders.
- `git ls-files .env.local .env .vercel node_modules .next data/market-state.json data/latest-strategies.json data/latest-backtest.json`

## Verification Result

- Focused production cache refresh regression passed: 1 file, 1 test, 14 skipped.
- Production smoke suite passed: 1 file, 15 tests.
- Focused CLI regression passed: 1 file, 2 tests, 57 skipped.
- Typecheck passed.
- Lint passed.
- Production build passed.
- `git diff --check` passed.
- Full test suite passed: 35 files, 429 tests.
- Local phase verifier reported 24 pass, 2 warnings, and 1 blocked check.
- Added-line secret keyword scan only hit fixed test placeholders and env var names; the filtered second pass found no real new secrets.
- Sensitive file check found no tracked local env, Vercel, build, dependency, or cache artifacts.

## Strategy Test Result

- Not applicable; this change affects authenticated deployment smoke coverage for the production ingestion cron path.

## UI/Browser Verification

- Browser verification not run; this is CLI and production smoke behavior covered by unit tests plus production build.

## Known Risks

- Local runtime readiness remains warning because Docker CLI is not installed on this machine.
- Local sync audit remains blocked until Docker/local Postgres and `POT_LOCAL_DATABASE_URL` are configured.
- Production deployment remains blocked by missing GitHub secret `VERCEL_TOKEN`; Vercel deployment will not start until that external secret exists.

## Next Checkpoint

- Add the CLI market report candidate found by the second explorer agent, or continue tightening deploy/API verification while external Vercel and local Postgres prerequisites are configured.
