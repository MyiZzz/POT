# Checkpoint: phase-2-route-step-dust-fields

## Phase

Phase 2: Short-term arbitrage engine upgrade.

## Objective

Expose graph-route integer output and dust assumptions as structured strategy step fields and render them in the strategy detail table.

## Completed Work

- Extended `StrategyStep` with optional `expectedOutputQuantity`, `dustQuantity`, and `dustEx`.
- Populated those fields from the graph route execution plan.
- Updated strategy detail route-step rendering to show per-step output quantity, dust quantity, and dust value.
- Updated graph route tests so structured output and dust fields are required on graph strategies.
- Updated algorithm documentation to include structured expected output and dust fields.

## Changed Files

- `docs/algorithms.md`
- `src/components/StrategyDetail.tsx`
- `src/lib/strategies/graph/executionPlan.ts`
- `src/lib/types.ts`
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
- `scan --top 50 --format json`: passed. Current cached scan returned 50 candidates, 2 graph strategies, and both graph strategies had non-zero `roundingLossEx`.
- First cached graph strategy `triangular-divine-exalted-omen-of-dextral-annulment` exposed step-level structured fields: `quantity=316`, `expectedOutputQuantity=1`, `dustQuantity=0.0029`, `dustEx=0.9834`.
- `benchmark strategies --top 120 --format json`: passed. Benchmark baseline remained `triangular`; current cached candidates were `recipe_3_to_1=13`, `cross_currency_flip=87`, `triangular=2`, `quadrilateral=0`, `multi_hop=0`.
- `sources validate --format json`: passed. POE2Scout returned ok with 12 sample items; poe2db returned ok; poe.ninja remained degraded; reference-only sources remained degraded/disabled as expected.
- `data audit --remote --local --format json`: passed. Both remote and local warehouse targets were present and reported `not_configured` in the current environment.
- `data refresh --dry-run --format json`: passed with 1079 assets/snapshots, 1400 exchange pairs, 7439 item-history rows, 7439 daily market stats, 30 raw samples, and latest snapshot hash `a1bc006fc0b220b0dda3d565ff383c29daa59f46f039f7ae79c263265b4071ce`.
- `git diff --check`: passed.

## Strategy Test Result

- Unit tests now require graph route execution plans to expose integer expected output and dust fields.
- Unit tests now require graph strategies to carry `expectedOutputQuantity`, `dustQuantity`, and `dustEx` on each graph route step.
- Existing strategy family, cycle validity, duplicate-cycle, benchmark, filter, and detail lookup tests still pass.

## UI / Browser Verification

`npm.cmd run build` passed. Production deployment should verify `/scanner`, `/strategies/[id]`, and `/api/strategies/[id]` after push so the structured dust fields render and serialize correctly.

## Known Risks

- The detail table shows English `out` and `dust` labels in both locale modes because the existing Traditional Chinese copy file is currently mojibake and should be repaired as a separate localization checkpoint.
- Structured dust values are only populated for graph-route `convert` steps; recipe and cross-source steps remain unchanged.
- Cloud Postgres remains unverified until `DATABASE_URL` is configured.

## Next Checkpoint

Add a dedicated strategy detail test or browser QA pass that exercises a live graph strategy detail URL and checks the route-step output/dust rendering end to end.

## Commit Hash

Implementation commit: `c5ce72f3ead33ec347081863a0db663911d79f40`

## Git Tag

`phase-2-route-step-dust-fields`
