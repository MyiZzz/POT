# Checkpoint: phase-2-strategy-persistence-evidence

## Phase

Phase 2: Short-Term Arbitrage Engine

## Objective

Add explicit persistence-window evidence to strategy-family benchmarks so experimental families can show whether backtest coverage repeats across multiple windows instead of relying only on one-off drawdown evidence.

## Completed Work

- Added `persistenceEvidence` to every strategy benchmark family.
- Reports now record persistence status, observed windows, required windows, trade count, source, window range, and reason.
- Default persistence threshold is 2 observed backtest windows per family.
- Added `--min-persistence-windows` to `benchmark strategies`.
- Added `minPersistenceWindows` to `/api/strategies/benchmark`.
- Added persistence evidence to Markdown and CSV benchmark exports.
- Added persistence evidence to the strategy detail family benchmark panel.
- Fixed `/api/strategies/benchmark` numeric query parsing so missing optional parameters use defaults instead of `0`.
- Stabilized the quant backtest API route test by bounding `maxWindows` while preserving label-filter coverage.

## Changed Files

- `docs/checkpoints/phase-2-strategy-persistence-evidence.md`
- `src/app/api/strategies/benchmark/route.ts`
- `src/cli/index.ts`
- `src/components/StrategyDetail.tsx`
- `src/lib/reports/benchmarkCsv.ts`
- `src/lib/reports/markdown.ts`
- `src/lib/strategies/benchmarkEvidence.ts`
- `src/lib/strategies/benchmarks.ts`
- `tests/unit/quantSignals.test.ts`
- `tests/unit/strategies.test.ts`

## Runtime Data Updated

No runtime market data was intentionally changed by this checkpoint.

## Database Migrations

None.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/strategies.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run cli -- benchmark strategies --top 50 --min-roi 0.02 --min-liquidity 10 --min-persistence-windows 2 --format json
npm.cmd exec -- tsx -
npm.cmd --silent run lint
npm.cmd --silent run typecheck
npm.cmd --silent test
npm.cmd --silent test -- tests/unit/quantSignals.test.ts
npm.cmd --silent test -- tests/unit/strategies.test.ts
npm.cmd --silent test
npm.cmd --silent run build
```

The first full test run found a stable timeout in `tests/unit/quantSignals.test.ts` because the API route test used the refreshed current cache with the route default `maxWindows=12`. The test now requests `maxWindows=2`, which still verifies API label filtering and keeps the test bounded.

## Verification Result

- Targeted strategy tests passed: 1 file, 21 tests.
- Targeted quant signal tests passed: 1 file, 14 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 15 files, 152 tests.
- Production build passed.
- Next route table still includes `/api/strategies/benchmark`.

## Strategy Test Result

- Benchmark family tests verify default quadrilateral persistence is `insufficient_windows` at 1/2 windows.
- Benchmark family tests verify multi-hop remains `no_backtest_trades`.
- Benchmark API tests verify `minPersistenceWindows=1` can make quadrilateral persistence `persistent`.
- Markdown and CSV tests verify persistence fields are exported.

## UI / Browser Verification

Local production server verification used:

```bash
node node_modules/next/dist/bin/next start -p 3016
```

with `POE2ARB_STORAGE=file`.

HTTP verification result:

```json
{
  "scanner": { "status": 200, "ms": 17003, "hasScanner": true },
  "strategyApi": {
    "status": 200,
    "id": "flip-chance-shard-poe2scout-poe2scout",
    "type": "cross_currency_flip"
  },
  "detailPage": { "status": 200, "hasBenchmark": true, "hasPersistence": true },
  "detailApi": {
    "status": 200,
    "hasPersistence": true,
    "persistence": "persistent",
    "windows": 4
  },
  "benchmarkApi": {
    "status": 200,
    "baseline": "triangular",
    "quadrilateralPersistence": "persistent",
    "requiredWindows": 1,
    "source": "fixture_family_balanced"
  },
  "quantApi": {
    "status": 200,
    "trades": 10,
    "accumulate": 10,
    "watch": 0
  }
}
```

## Known Risks

- Persistence evidence is still fixture-family-balanced backtest evidence, not live warehouse persistence.
- Current live filtered data may have zero quadrilateral or multi-hop candidates; family persistence can therefore coexist with a current recommendation of `reject`.
- Experimental strategies are intentionally still kept at `watch` even when fixture persistence is present; live fill evidence and warehouse-backed persistence are still required before promotion.
- Phase 1 production readiness remains blocked by external requirements: `DATABASE_URL`, remote/local sync configuration, and hourly Vercel cron plan support.

## Next Checkpoint

Continue Phase 2 by adding warehouse-backed persistence when `DATABASE_URL` is available, or continue Phase 3 by expanding strategy detail controls around benchmark evidence.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-2-strategy-persistence-evidence-prod`
