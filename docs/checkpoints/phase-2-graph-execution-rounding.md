# Checkpoint: phase-2-graph-execution-rounding

## Phase

Phase 2: Short-term arbitrage engine upgrade.

## Objective

Make graph-route strategies account for integer route sizing and dust instead of treating triangle, quadrilateral, and multi-hop cycles as frictionless fractional conversions.

## Completed Work

- Added `src/lib/strategies/graph/executionPlan.ts` for graph-route execution planning.
- Sized graph routes into whole starting lots.
- Floors every expected output leg to an integer visible quantity.
- Estimates per-leg dust and converts that dust into `roundingLossEx`.
- Rejects routes that would round any leg below one output unit.
- Subtracts `roundingLossEx` from graph-route net profit.
- Replaced inline graph-route step generation in `triangularArbitrage.ts` with the shared execution plan.
- Updated graph-route manual execution copy to include expected integer output and rounding abort checks.
- Documented the integer execution and rounding-loss model in `docs/algorithms.md`.
- Added strategy tests for integer execution plans and non-zero graph-route rounding loss.

## Changed Files

- `docs/algorithms.md`
- `src/lib/strategies/graph/executionPlan.ts`
- `src/lib/strategies/triangularArbitrage.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

None.

## Commands Run

```bash
npm.cmd test -- tests/unit/strategies.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run cli -- scan --top 50 --format json
npm.cmd run cli -- benchmark strategies --top 120 --format json
npm.cmd run cli -- sources validate --format json
npm.cmd run cli -- data audit --remote --local --format json
npm.cmd run cli -- data refresh --dry-run --format json
git diff --check
```

Also ran a changed-diff credential-shape scan. No real credential-shaped values were found.

## Verification Result

- `npm.cmd test -- tests/unit/strategies.test.ts`: passed, 10 tests.
- `npm.cmd run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm.cmd run lint`: passed.
- `npm.cmd test`: passed, 8 files and 61 tests.
- `npm.cmd run build`: passed and generated all current app/API routes.
- `scan --top 50 --format json`: passed. Current cached scan returned 50 candidates: `recipe_3_to_1=9`, `cross_currency_flip=39`, `triangular=2`; both graph candidates carried non-zero rounding loss. First graph candidate was `triangular` with `roundingLossEx=1.7799`.
- `benchmark strategies --top 120 --format json`: passed. Benchmark baseline remained `triangular`; current cached candidates were `recipe_3_to_1=13`, `cross_currency_flip=87`, `triangular=2`, `quadrilateral=0`, `multi_hop=0`. The longer graph families were rejected under integer rounding and current live-cache economics.
- `sources validate --format json`: passed. POE2Scout returned ok with 12 sample items; poe2db returned ok; poe.ninja remained degraded; reference-only sources remained degraded/disabled as expected.
- `data audit --remote --local --format json`: passed. Both remote and local warehouse targets were present and reported `not_configured` in the current environment.
- `data refresh --dry-run --format json`: passed with 1079 assets/snapshots, 1400 exchange pairs, 7354 item-history rows, 7354 daily market stats, 30 raw samples, and latest snapshot hash `0bb01174ccd50eff8886aacbc257d279cc9e034d301585ca377ff0a4bc436702`.
- `git diff --check`: passed.

## Strategy Test Result

- Unit tests prove graph-route execution plans generate integer input/output quantities and explicit dust.
- Unit tests prove graph strategies now expose non-zero `roundingLossEx` instead of hiding route dust.
- Existing tests still prove fixture dry-run emits `recipe_3_to_1`, `cross_currency_flip`, `triangular`, and `quadrilateral` candidates.
- Existing tests still prove cycle search returns simple directed cycles without duplicate rotations.

## UI / Browser Verification

No UI rendering code changed. `npm.cmd run build` passed. Production smoke should verify the scanner and strategy APIs after deployment.

## Known Risks

- Current live-cache graph candidates became stricter: quadrilateral and multi-hop families did not survive integer lot sizing in the benchmark run. This is expected risk surfacing, not a regression in cycle search.
- The execution plan uses source `fromPriceEx` and `toPriceEx` where available to estimate starting lots and dust value; source price inconsistencies can affect the dust estimate.
- Route capacity still uses source volume/stock proxies rather than real order-book depth.
- Cloud Postgres remains unverified until `DATABASE_URL` is configured.

## Next Checkpoint

Add persisted strategy research evidence or scanner/API display affordances that expose route rounding loss, dust, and integer-lot assumptions clearly for each graph strategy detail view.

## Commit Hash

Implementation commit: `bcdefa232c9493f750a8108474ebab4ce44504cd`

## Git Tag

`phase-2-graph-execution-rounding`
