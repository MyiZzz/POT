# Checkpoint: Phase 2 Strategy Family Benchmark Evidence

- checkpoint name: phase-2-strategy-family-benchmark-evidence
- phase: Phase 2 - Short-Term Arbitrage Engine
- created at: 2026-06-22T04:56:56+08:00
- implementation commit: a29fde485328b4ff156e06e002f1e7f6d2f008dc
- git tag: phase-2-strategy-family-benchmark-evidence

## Objective

Expose scanner-level research evidence for baseline and experimental strategy families so strategy scans better satisfy the Phase 2 requirement to keep experimental routes separate from baseline promotion until benchmark evidence is visible.

## Completed Work

- Extended `summarizeStrategyFamilies` with research and benchmark fields:
  - strategy types per family,
  - hypotheses,
  - expected edges,
  - benchmark baselines,
  - minimum/median/maximum net ROI evidence,
  - false-positive proxy,
  - liquidity profile,
  - fill-risk profile,
  - recommendation and reason.
- Updated strategy scan Markdown output to include a richer family comparison table and research benchmark notes.
- Preserved existing scanner/UI summary fields so existing API and component consumers remain compatible.
- Added unit assertions for the new strategy family benchmark evidence and Markdown output.

## Changed Files

- `src/lib/strategies/familyComparison.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/strategies.test.ts`
- `docs/checkpoints/phase-2-strategy-family-benchmark-evidence.md`

## Database Migrations

- None.

## Commands Run

```powershell
npm.cmd --silent test -- tests/unit/strategies.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent run cli -- scan --format markdown --top 3 --min-roi 0.02 --min-liquidity 10
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format json --retry-count 0 --concurrency 2 --timeout-ms 10000
git diff --check
```

## Verification Result

- Targeted strategy tests passed: 1 file, 25 tests.
- Typecheck passed.
- Lint passed.
- Strategy scan Markdown smoke showed:
  - `false_positive_proxy`,
  - `Research Benchmark Notes`,
  - baseline and experimental recommendations,
  - liquidity profile,
  - fill-risk profile.
- Full test suite passed: 32 files, 363 tests.
- Production build passed.
- Phase verifier completed with:
  - pass: 26,
  - warning: 1,
  - blocked: 3.

## Strategy Test Result

The strategy unit suite now verifies that scanner family summaries expose:

- experimental strategy types `quadrilateral` and `multi_hop`,
- triangular benchmark baseline for experimental families,
- hypotheses and expected edges,
- false-positive proxy,
- median capacity evidence,
- liquidity and fill-risk profiles,
- baseline/watch/reject recommendation evidence.

## UI / Browser Verification

- No browser session was started in this checkpoint.
- `npm run build` verified the Next.js app routes and production compilation.
- CLI Markdown output was smoke-tested because this change is primarily report/API evidence output.

## Known Risks

- Experimental family recommendations are scanner-evidence labels only; they do not promote experimental routes into the baseline ranking.
- Live Vercel production remains externally blocked by the connected project state returning `402 DEPLOYMENT_DISABLED`.
- Phase 1 verifier still requires actual configured cloud/local Postgres URLs and cron secrets before remote sync, local sync, and protected cron readiness can pass.

## Next Checkpoint

- Continue Phase 2 by either strengthening per-type benchmark display in the scanner UI or adding deeper strategy-family persistence/backtest evidence where it does not require production credentials.
