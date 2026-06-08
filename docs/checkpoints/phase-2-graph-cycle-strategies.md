# Checkpoint: phase-2-graph-cycle-strategies

## Phase

Phase 2: Short-term arbitrage engine upgrade.

## Objective

Move the exchange-route scanner toward the goal graph architecture and make quadrilateral routes a first-class strategy family instead of folding 4-leg cycles into generic multi-hop output.

## Completed Work

- Added `src/lib/strategies/graph/` with graph construction, directed simple-cycle search, and shared route pricing helpers.
- Refactored the route scanner to enumerate:
  - 3-hop `triangular` baseline cycles,
  - 4-hop `quadrilateral` cycles,
  - 5-hop `multi_hop` experimental cycles.
- Added `quadrilateral` to `StrategyType`, UI filter options, Traditional Chinese labels, and backtest type buckets.
- Improved graph-route playbooks with explicit step-by-step manual conversion instructions and close-back verification.
- Added fixture exchange edges that prove quadrilateral detection in tests.
- Fixed `scan --format json` and `scan --format csv` so machine-readable outputs are not polluted by trailing Markdown text.
- Updated algorithm documentation for graph construction, cycle search, quadrilateral output, and experimental multi-hop handling.

## Changed Files

- `docs/algorithms.md`
- `src/cli/index.ts`
- `src/components/StrategyTable.tsx`
- `src/lib/fixtures/demoMarket.ts`
- `src/lib/i18n.ts`
- `src/lib/simulation/backtest.ts`
- `src/lib/strategies/graph/buildExchangeGraph.ts`
- `src/lib/strategies/graph/cycleSearch.ts`
- `src/lib/strategies/graph/graphTypes.ts`
- `src/lib/strategies/graph/routePricing.ts`
- `src/lib/strategies/triangularArbitrage.ts`
- `src/lib/types.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

None.

## Commands Run

```bash
npm run typecheck
npm test
npm run lint
npm run cli -- scan --dry-run --top 100 --format json
npm run build
npm run cli -- backtest --from 2026-06-01 --to 2026-06-07 --capital-ex 1000 --format json
npm run cli -- scan --dry-run --top 10 --format csv
npm run cli -- sources validate --format json
```

## Verification Result

- `npm run typecheck`: passed.
- `npm test`: passed, 5 files and 18 tests.
- `npm run lint`: passed.
- `npm run build`: passed with Next.js 16.2.7.
- `scan --format json`: parsed successfully and reported current cache type counts: `cross_currency_flip=60`, `multi_hop=2`, `quadrilateral=8`, `recipe_3_to_1=8`, `triangular=22`.
- `scan --format csv`: stayed pure CSV and did not append `Next validation`.
- `sources validate`: POE2Scout `ok`, poe2db `ok`, poe.ninja `degraded`, reference-only sources isolated.

## Strategy Test Result

- Unit tests prove fixture dry-run emits `recipe_3_to_1`, `cross_currency_flip`, `triangular`, and `quadrilateral`.
- Unit tests prove directed simple cycles are valid and deduped by rotation.
- Backtest JSON ran successfully and includes the new `quadrilateral` type bucket.

## UI / Browser Verification

`npm run build` passed and included the existing dashboard/detail routes. Production smoke test should be run after deployment.

## Known Risks

- Quadrilateral routes are now a separate family, but promotion/rejection benchmarking is still basic.
- 5-hop `multi_hop` remains experimental and still needs dedicated benchmark reports before it should influence main ranking decisions.
- Route capacity still uses source volume/stock proxies rather than real order-book depth.
- poe.ninja remains degraded-safe due current endpoint validation errors.
- Cloud Postgres remains unverified until `DATABASE_URL` is configured.

## Next Checkpoint

Add strategy benchmark output that compares triangular baseline, quadrilateral routes, and experimental multi-hop routes by candidate count, ROI distribution, fill risk, and liquidity profile.

## Commit Hash

Implementation commit: `4152c24c0e5205e1e73bf2caf841c03b89767f49`

## Git Tag

`phase-2-graph-cycle-strategies`
