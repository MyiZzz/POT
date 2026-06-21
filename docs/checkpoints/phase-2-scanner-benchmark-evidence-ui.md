# Checkpoint: Phase 2 Scanner Benchmark Evidence UI

- checkpoint name: phase-2-scanner-benchmark-evidence-ui
- phase: Phase 2 - Short-Term Arbitrage Engine
- created at: 2026-06-22T05:15:01+08:00
- implementation commit: 0fc3f0e27fabf95ee318485f26c527b1af20421a
- git tag: phase-2-scanner-benchmark-evidence-ui

## Objective

Move strategy-family benchmark evidence from portable reports into the scanner UI so baseline and experimental strategy families are visibly separated with recommendation, benchmark baseline, false-positive proxy, fill-risk, and liquidity evidence.

## Completed Work

- Added benchmark evidence to the scanner family comparison strip:
  - recommendation,
  - benchmark baseline,
  - false-positive proxy,
  - median route capacity,
  - tooltip evidence for recommendation reason, liquidity profile, and fill-risk profile.
- Kept the scanner layout dense and within the existing full-width comparison strip.
- Added static render coverage to verify the scanner page exposes the new benchmark UI evidence.

## Changed Files

- `src/components/StrategyTable.tsx`
- `src/app/globals.css`
- `tests/unit/scannerPage.test.ts`
- `docs/checkpoints/phase-2-scanner-benchmark-evidence-ui.md`

## Database Migrations

- None.

## Commands Run

```powershell
npm.cmd --silent test -- tests/unit/scannerPage.test.ts
npm.cmd --silent test -- tests/unit/strategies.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
git diff --check
```

## Verification Result

- Scanner page render test passed: 1 test.
- Strategy tests passed: 25 tests.
- Typecheck passed.
- Lint passed.
- Full test suite passed: 32 files, 363 tests.
- Production build passed.
- Diff check passed.
- Sensitive scan found no secrets in changed files.

## Strategy Test Result

The scanner page now renders benchmark evidence including:

- `FP proxy`,
- `benchmark triangular`,
- the experimental recommendation reason showing stronger fill/liquidity evidence is required before watchlist treatment.

## UI / Browser Verification

- Static React render verification passed through `tests/unit/scannerPage.test.ts`.
- Production build verified the scanner route compiles.
- No live browser screenshot was captured in this checkpoint; the UI change is covered by server-rendered HTML assertions and Next.js production build.

## Known Risks

- This checkpoint surfaces existing benchmark evidence only; it does not promote experimental families into the baseline ranking.
- Vercel production remains externally disabled with `402 DEPLOYMENT_DISABLED`.
- Phase 1 remote/local sync and protected cron readiness still require configured database URLs and production cron secrets.

## Next Checkpoint

- Continue Phase 2 by improving strategy-detail benchmark drilldowns or persistence/backtest evidence for experimental families without requiring production credentials.
