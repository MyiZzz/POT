# Phase 4 Backtest Max Windows Normalization

- checkpoint name: phase-4-backtest-max-windows-normalization
- phase: Phase 4 - Long-Term Quant Signal Engine
- objective: Keep `/backtest` page state and quant backtest export links aligned with the API/core lower bound for replay `maxWindows`.
- commit hash: 6efe5178046d1df1ca6480f5f16270a6a61c85b8
- git tag: phase-4-backtest-max-windows-normalization

## Completed Work

- Normalized the `/backtest` page `maxWindows` lower bound from 1 to 2.
- Kept page-generated quant backtest CSV and Markdown export links aligned with `/api/quant/backtest` and core quant replay behavior.
- Added static-render regression coverage for `maxWindows=1` ensuring page export links use `maxWindows=2`.

## Changed Files

- `src/app/backtest/page.tsx`
- `tests/unit/backtestPage.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/backtestPage.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- src/app/backtest/page.tsx tests/unit/backtestPage.test.ts | Select-String -Pattern 'postgres://|postgresql://|DATABASE_URL=|POT_LOCAL_DATABASE_URL=|api[_-]?key=|secret=|token=|password=' -CaseSensitive:$false
```

## Verification Result

- Focused backtest page tests: 9 passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 495 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan: no matches.

## Strategy Test Result

- Quant replay rendering was covered by static page tests; strategy math was not changed.

## UI/Browser Verification

- Static render verified `/backtest?...&maxWindows=1` emits quant backtest export links with `maxWindows=2` and no `maxWindows=1`.

## Known Risks

- The visible replay summary still reports actual evaluated windows, which can be lower than the requested `maxWindows` when fixture history is short.
- Vercel deployment configuration remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; prioritize small parameter-contract gaps in UI/API/report surfaces.
