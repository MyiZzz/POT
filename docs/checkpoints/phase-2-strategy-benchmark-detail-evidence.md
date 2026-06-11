# Checkpoint: phase-2-strategy-benchmark-detail-evidence

## Phase

Phase 2: Short-Term Arbitrage Engine

## Objective

Surface strategy-family benchmark and backtest evidence in the scanner/detail workflow so non-baseline strategy families can be inspected with explicit evidence instead of only CLI exports.

## Completed Work

- Added a shared benchmark evidence helper that attaches fixture family-balanced backtest evidence to benchmark reports by default.
- Added a read-only `/api/strategies/benchmark` endpoint for family benchmark reports.
- Added `benchmarkFamily` evidence to `/api/strategies/[id]`.
- Added a family benchmark panel to strategy detail pages with candidates, median ROI, drawdown, win rate, recommendation, evidence reasons, and promotion-gate failures.
- Refactored benchmark report construction so detail views can reuse already-scanned strategies instead of triggering an extra scanner pass.
- Updated the `benchmark strategies` CLI command to use the shared benchmark evidence helper.
- Fixed local production verification storage selection: `POE2ARB_STORAGE=file` now explicitly overrides blob credentials loaded from `.env.local`.
- Added unit coverage for benchmark API output, detail family lookup, and explicit file-storage override behavior.

## Changed Files

- `docs/checkpoints/phase-2-strategy-benchmark-detail-evidence.md`
- `src/app/api/strategies/[id]/route.ts`
- `src/app/api/strategies/benchmark/route.ts`
- `src/app/globals.css`
- `src/app/strategies/[id]/page.tsx`
- `src/cli/index.ts`
- `src/components/StrategyDetail.tsx`
- `src/lib/storage/fileStore.ts`
- `src/lib/strategies/benchmarkEvidence.ts`
- `src/lib/strategies/benchmarks.ts`
- `tests/unit/refresh.test.ts`
- `tests/unit/strategies.test.ts`

## Runtime Data Updated

No runtime market data was intentionally changed by this checkpoint.

## Database Migrations

None.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/strategies.test.ts tests/unit/dashboard.test.ts
npm.cmd --silent run lint
npm.cmd --silent run typecheck
npm.cmd --silent test
npm.cmd --silent test -- tests/unit/cli.test.ts
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent test -- tests/unit/refresh.test.ts tests/unit/strategies.test.ts tests/unit/dashboard.test.ts
npm.cmd --silent run lint
npm.cmd --silent run typecheck
npm.cmd --silent test
npm.cmd --silent run build
```

The first full test run was started alongside lint/typecheck and hit a `tests/unit/cli.test.ts` timeout under process contention. The same CLI test file and the full suite passed when rerun sequentially.

## Verification Result

- Targeted strategy/dashboard tests passed: 2 files, 24 tests.
- Targeted refresh/strategy/dashboard tests passed: 3 files, 35 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 15 files, 152 tests.
- Production build passed.
- Next route table includes `/api/strategies/benchmark`.

## Strategy Test Result

- `exposes strategy benchmark evidence through the read-only API` verifies the benchmark API shape and fixture evidence source.
- `looks up benchmark family evidence for strategy detail panels` verifies family lookup and per-family drawdown status.
- Existing strategy tests continue to cover scanner math, cycle validity, playbook consistency, benchmark exports, and family promotion gates.

## UI / Browser Verification

Local production server verification used:

```bash
node node_modules/next/dist/bin/next start -p 3016
```

with `POE2ARB_STORAGE=file`.

HTTP verification result:

```json
{
  "scanner": { "status": 200, "ms": 5666, "hasScanner": true },
  "strategyApi": {
    "status": 200,
    "id": "recipe-lesser-essence-of-thawing-greater-essence-of-thawing",
    "type": "recipe_3_to_1"
  },
  "detailPage": { "status": 200, "hasBenchmark": true },
  "detailApi": {
    "status": 200,
    "hasBenchmarkFamily": true,
    "benchmarkType": "recipe_3_to_1",
    "drawdownStatus": "backtested"
  },
  "benchmarkApi": {
    "status": 200,
    "baseline": "triangular",
    "quadrilateralEvidence": "no_backtest_trades",
    "source": "fixture_family_balanced"
  }
}
```

## Known Risks

- Benchmark evidence still uses fixture family-balanced backtests and should not be treated as live profit proof.
- Current live filtered data can have no quadrilateral or multi-hop candidates, so family evidence may show `no_backtest_trades` depending on query size and filters.
- Phase 1 production readiness remains blocked by external requirements: `DATABASE_URL`, remote/local sync configuration, and hourly Vercel cron plan support.
- Strategy detail pages reuse the current scanner candidate set for family benchmark distribution; this is intentionally bounded to avoid making the scanner first load do extra benchmark scans.

## Next Checkpoint

Continue Phase 2 by adding persistence-window evidence for experimental strategy families or Phase 3 by expanding strategy detail interactions around benchmark evidence.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-2-strategy-benchmark-detail-evidence-prod`
