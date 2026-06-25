# Phase 2 Backtest API Format Validation Gate

- checkpoint name: phase-2-backtest-api-format-validation-gate
- phase: Phase 2 - Short-Term Arbitrage Engine
- objective: Make backtest report APIs fail fast on unsupported export formats instead of silently returning JSON.
- commit hash: b6ddf179fbd45afb8d5026262a6768c8aa128219
- git tag: phase-2-backtest-api-format-validation-gate

## Completed Work

- Promoted the strategy API format parser into a shared API report format helper.
- Kept existing strategy API format validation behavior intact through the shared helper.
- Added `400 unknown_format` responses for unsupported `format` values on:
  - `/api/backtest`
  - `/api/backtest/history`
- Rejected invalid `/api/backtest` formats before running replay work.
- Added regression coverage for `format=yaml` across current and persisted backtest API surfaces.

## Changed Files

- `src/app/api/reportFormat.ts`
- `src/app/api/backtest/route.ts`
- `src/app/api/backtest/history/route.ts`
- `src/app/api/strategies/route.ts`
- `src/app/api/strategies/[id]/route.ts`
- `src/app/api/strategies/benchmark/route.ts`
- `tests/unit/backtest.test.ts`
- `tests/unit/backtestApi.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/backtest.test.ts tests/unit/backtestApi.test.ts
npm.cmd test -- tests/unit/strategies.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
```

## Verification Result

- Focused backtest API tests: 2 files passed, 15 tests passed.
- Strategy API regression tests: 38 passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 483 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan found only existing test assertions for the word `password`, no credentials or secret values.

## Strategy Test Result

- Backtest/API contract checkpoint; not strategy-math specific.

## UI/Browser Verification

- Not applicable; API contract only.

## Known Risks

- Clients accidentally relying on unknown backtest API `format` values falling back to JSON must switch to an explicit supported format.
- Vercel deployment configuration remains intentionally deferred until the local goal work is complete.

## Next Checkpoint

- Cleanly report invalid `data backfill --from/--to` dates and inverted windows through stdout instead of top-level stderr.
