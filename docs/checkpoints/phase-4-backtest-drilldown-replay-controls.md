# Phase 4 Backtest Drilldown Replay Controls

- checkpoint name: phase-4-backtest-drilldown-replay-controls
- phase: Phase 4 - Long-Term Quant Signal Engine
- objective: Preserve active quant replay controls when opening `/backtest` drilldown filters.
- commit hash: e3041657c2ff9394c11ab132c041f555a6c59ce1
- git tag: phase-4-backtest-drilldown-replay-controls

## Completed Work

- Replaced lossy `/backtest` drilldown link helpers with a replay-aware filter href helper.
- Kept `top`, `horizonHours`, and normalized `maxWindows` on lower family, label, and category drilldown links.
- Preserved the active category when opening family or label drilldowns.
- Preserved the active preset when opening category drilldowns unless an explicit family or label filter is selected.
- Added static render regression coverage to block bare `/backtest?family=...`, `/backtest?label=...`, and `/backtest?category=...` drilldown links.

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
git diff -- src/app/backtest/page.tsx tests/unit/backtestPage.test.ts | Select-String -Pattern 'postgres(ql)?://[^\s"'']+|sk-[A-Za-z0-9]|VERCEL_TOKEN=|DATABASE_URL=|POT_LOCAL_DATABASE_URL='
```

## Verification Result

- Focused backtest page tests: 9 passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 502 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan: no matches.

## UI Verification

- `/backtest?preset=season-demand&category=currency&top=20&horizonHours=1&maxWindows=4` now renders family links with `category=currency&top=20&horizonHours=1&maxWindows=4`.
- Label links now keep `category=currency&top=20&horizonHours=1&maxWindows=4`.
- Category clear and preset category links still keep the replay controls.

## Known Risks

- Drilldown links intentionally keep replay state, so users who want default replay controls should use the base navigation link instead.
- Vercel deployment configuration remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; run a fresh read-only scan before choosing the next small fix.
