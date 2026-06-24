# Phase 4 Quant Backtest Input Order

Date: 2026-06-25
Phase: Phase 4
Git tag: `phase-4-quant-backtest-input-order`
Code commit: `a797139927fa6f08c14d3b8d1d2ca27b194b83f8`

## Objective

Keep quant signal backtests reproducible by preventing `runQuantSignalBacktest` from mutating caller-provided state windows.

## Completed Work

- Copied caller-provided backtest states before chronological sorting.
- Preserved the existing chronological evaluation order inside the backtest.
- Added regression coverage proving reversed caller input remains reversed after the backtest runs.

## Changed Files

- `src/lib/quant/backtest.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

- None

## Commands Run

- `npm.cmd test -- tests/unit/quantSignals.test.ts`
- `npm.cmd run typecheck`
- `npm.cmd run lint`
- `npm.cmd run build`
- `git diff --check`
- `npm.cmd test`
- `npm.cmd --silent run cli -- phase verify --local-only --format json`
- Added-line secret keyword scan for the changed quant files.
- `git ls-files .env.local .env .vercel node_modules .next data/market-state.json data/latest-strategies.json data/latest-backtest.json`

## Verification Result

- Quant signal unit suite passed: 1 file, 37 tests.
- Typecheck passed.
- Lint passed.
- Production build passed.
- `git diff --check` passed.
- Full test suite passed: 35 files, 424 tests.
- Local phase verifier reported 24 pass, 2 warnings, and 1 blocked check.
- Added-line secret keyword scan found no new secrets.
- Sensitive file check found no tracked local env, Vercel, build, dependency, or cache artifacts.

## Strategy Test Result

- Not applicable; this change affects long-term quant signal backtesting, not short-term strategy ranking.

## UI/Browser Verification

- Browser verification not run; this is a quant backtest behavior change covered by unit tests and production build.

## Known Risks

- Local runtime readiness remains warning because Docker CLI is not installed on this machine.
- Local sync audit remains blocked until Docker/local Postgres and `POT_LOCAL_DATABASE_URL` are configured.
- Production deployment remains blocked by missing GitHub secret `VERCEL_TOKEN`; Vercel deployment will not start until that external secret exists.

## Next Checkpoint

- Continue tightening quant backtest correctness and Phase 2 strategy output while external Vercel and local Postgres prerequisites are configured.
