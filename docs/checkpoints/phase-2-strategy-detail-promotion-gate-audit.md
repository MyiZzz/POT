# Checkpoint: Phase 2 Strategy Detail Promotion Gate Audit

- checkpoint name: phase-2-strategy-detail-promotion-gate-audit
- phase: Phase 2 - Short-Term Arbitrage Engine
- created at: 2026-06-22T05:24:56+08:00
- implementation commit: a528e57d48b8def7eb6a0cd7489e8bf5c6c1ce8b
- git tag: phase-2-strategy-detail-promotion-gate-audit

## Objective

Make strategy-detail benchmark evidence more auditable by showing the promotion gate thresholds and pass/fail status that explain why a strategy family remains baseline, watch, or reject.

## Completed Work

- Added a `Promotion gate audit` block to the strategy detail panel.
- Exposed:
  - benchmark baseline,
  - median ROI gate,
  - liquidity gate,
  - fill-probability gate,
  - high-risk gate,
  - false-positive proxy.
- Kept the data source unchanged by reusing the existing `StrategyBenchmarkFamily.promotionGate` and `falsePositiveProxy` fields.
- Extended scanner page static-render coverage for the new detail block.

## Changed Files

- `src/components/StrategyDetail.tsx`
- `tests/unit/scannerPage.test.ts`
- `docs/checkpoints/phase-2-strategy-detail-promotion-gate-audit.md`

## Database Migrations

- None.

## Commands Run

```powershell
npm.cmd --silent test -- tests/unit/scannerPage.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
git diff --check
```

## Verification Result

- Scanner page render test passed: 1 test.
- Typecheck passed.
- Lint passed.
- Full test suite passed: 32 files, 363 tests.
- Production build passed.
- Diff check passed.
- Sensitive scan found no secrets in changed files.

## Strategy Test Result

The scanner page static render now verifies that strategy details include:

- `Promotion gate audit`,
- `median ROI gate`,
- `false-positive proxy`.

## UI / Browser Verification

- Static React render verification passed through `tests/unit/scannerPage.test.ts`.
- `npm run build` verified the scanner and strategy-detail routes compile in production mode.
- No live browser screenshot was captured in this checkpoint.

## Known Risks

- The gate audit is display-only and does not change strategy ranking, promotion, or filtering behavior.
- Experimental strategy families still require stronger persistence and live fill evidence before promotion.
- Vercel production remains externally disabled with `402 DEPLOYMENT_DISABLED`.
- Phase 1 remote/local sync and protected cron readiness still require configured database URLs and production cron secrets.

## Next Checkpoint

- Continue Phase 2 by improving persistence/backtest evidence for experimental families or by exposing benchmark history in reports/API without requiring production credentials.
