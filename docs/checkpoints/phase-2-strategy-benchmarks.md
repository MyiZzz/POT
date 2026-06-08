# Checkpoint: phase-2-strategy-benchmarks

## Phase

Phase 2: Short-term arbitrage engine upgrade.

## Objective

Add research-grade benchmark reporting so baseline and experimental strategy families can be compared before experimental routes are promoted into the main strategy workflow.

## Completed Work

- Added `buildStrategyBenchmarkReport()` for family-level benchmark summaries.
- Added CLI command:

```bash
npm run cli -- benchmark strategies --top 250 --format markdown|json|csv
```

- Added Markdown and CSV benchmark renderers.
- Compared baseline families (`recipe_3_to_1`, `cross_currency_flip`, `triangular`) against experimental families (`quadrilateral`, `multi_hop`).
- Reported candidate count, ROI min/median/max, average fill probability, average liquidity, false-positive proxy, freshness sensitivity, and recommendation.
- Kept experimental promotion conservative: experimental families can be `watch` or `reject`, but are not promoted by ROI alone.
- Added tests for benchmark family separation and report rendering.
- Documented benchmark behavior in `docs/algorithms.md` and README.

## Changed Files

- `README.md`
- `docs/algorithms.md`
- `src/cli/index.ts`
- `src/lib/reports/benchmarkCsv.ts`
- `src/lib/reports/markdown.ts`
- `src/lib/strategies/benchmarks.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

None.

## Commands Run

```bash
npm run typecheck
npm test
npm run lint
npm run cli -- benchmark strategies --top 100 --format markdown
npm run cli -- benchmark strategies --top 100 --format json
npm run cli -- benchmark strategies --top 100 --format csv
npm run build
npm run cli -- sources validate --format json
npm run cli -- scan --dry-run --top 50 --format json
```

## Verification Result

- `npm run typecheck`: passed.
- `npm test`: passed, 5 files and 20 tests.
- `npm run lint`: passed.
- `npm run build`: passed with Next.js 16.2.7.
- `benchmark strategies --format markdown`: passed and rendered research notes.
- `benchmark strategies --format json`: parsed successfully with `totalCandidates=100`, baseline `triangular`, and family recommendations.
- `benchmark strategies --format csv`: stayed pure CSV without Markdown.
- `sources validate`: POE2Scout `ok`, poe2db `ok`, poe.ninja `degraded`, reference-only sources isolated.
- `scan --top 50 --format json`: parsed successfully and included `quadrilateral=2`.

## Strategy Test Result

- Unit tests prove baseline and experimental strategy families are benchmarked separately.
- Unit tests prove benchmark Markdown and CSV renderers include quadrilateral and multi-hop output.

## UI / Browser Verification

`npm run build` passed. Production smoke test should be run after deployment.

## Known Risks

- Benchmarking is still source-snapshot based; it does not yet measure persistence across multiple live hourly windows.
- False-positive proxy uses high-risk share until real next-hour fill outcomes are stored in Postgres.
- Cloud Postgres remains unverified until `DATABASE_URL` is configured.
- poe.ninja remains degraded-safe due current endpoint validation errors.

## Next Checkpoint

Persist benchmark runs into the warehouse after `DATABASE_URL` is configured, then add multi-window persistence analysis for promotion/rejection decisions.

## Commit Hash

Implementation commit: `633188dcb104453d6b491383a5d80d2078c683e7`

## Git Tag

`phase-2-strategy-benchmarks`
