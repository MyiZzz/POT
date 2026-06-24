# Phase 2 Scanner Next-Hour Fill Estimates

Date: 2026-06-24
Phase: Phase 2
Git tag: `phase-2-scanner-next-hour-fill-estimates`
Code commit: `bbcb297d8106d63fda58ca1edf3f5ce1e5d04ff4`

## Objective

Expose existing strategy next-hour and fill-probability evidence directly in the scanner candidate table so short-term routes can be compared without opening each detail view.

## Completed Work

- Added expected T+1h net ROI to the scanner table P&L cell.
- Added fill probability to the scanner table size/evidence cell.
- Kept the existing strategy detail page as the complete playbook, risk, abort, and source-reference view.
- Added SSR coverage for the scanner table row evidence.

## Changed Files

- `src/components/StrategyTable.tsx`
- `tests/unit/strategyTable.test.ts`

## Database Migrations

- None

## Commands Run

- `npm.cmd test -- tests/unit/strategyTable.test.ts`
- `npm.cmd test -- tests/unit/scannerPage.test.ts`
- `git diff --check`
- `npm.cmd run typecheck`
- `npm.cmd run lint`
- `npm.cmd test`
- `npm.cmd run build`
- `npm.cmd --silent run cli -- phase verify --local-only --include-unit-tests --format json`
- Added-line secret keyword scan for the changed scanner table and test file.
- `git ls-files .env.local .env .vercel node_modules .next data/market-state.json data/latest-strategies.json data/latest-backtest.json`

## Verification Result

- Strategy table unit test passed: 1 test.
- Scanner page unit test passed: 1 test.
- Typecheck passed.
- Lint passed.
- Full test suite passed: 35 files, 420 tests.
- Production build passed.
- `git diff --check` passed.
- Phase verifier with bounded unit tests passed the bounded Phase 1 unit suite; remaining non-pass checks were local runtime readiness and local sync audit.
- Added-line secret keyword scan found no new secrets.
- Sensitive file check found no tracked local env, Vercel, build, dependency, or cache artifacts.

## Strategy Test Result

- Scanner table SSR coverage now proves expected T+1h and fill probability are visible in candidate rows.
- Existing strategy tests still cover route math, fees, wear, liquidity filters, playbooks, benchmark evidence, and no-lookahead backtests.

## UI/Browser Verification

- Browser verification not run; the change is server-rendered table copy covered by SSR unit tests and production build.

## Known Risks

- Local sync audit remains blocked until Docker and `POT_LOCAL_DATABASE_URL` are configured for the local warehouse.
- Production deployment remains blocked by missing external GitHub/Vercel configuration, especially `VERCEL_TOKEN`.
- Production cron persistence still requires Vercel `CRON_SECRET` or `POE2ARB_REFRESH_SECRET` and `DATABASE_URL`.

## Next Checkpoint

- Resolve GitHub/Vercel deployment secrets, then rerun production deploy and scheduler verification.
