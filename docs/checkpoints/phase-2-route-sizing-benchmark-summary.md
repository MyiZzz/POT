# Checkpoint: phase-2-route-sizing-benchmark-summary

## Phase

Phase 2: Short-Term Arbitrage Engine

## Objective

Carry capital-aware route sizing evidence from individual strategies into benchmark family summaries and exports.

## Completed Work

- Added route sizing summary fields to `StrategyBenchmarkFamily`.
- Aggregated median evaluated size count, median selected size, and sampled net ROI range per strategy family.
- Added a route sizing profile string for benchmark research notes.
- Added route sizing benchmark columns to benchmark Markdown and CSV exports.
- Added regression coverage for benchmark JSON, Markdown, and CSV route sizing evidence.

## Changed Files

- `src/lib/strategies/benchmarks.ts`
- `src/lib/reports/benchmarkCsv.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/strategies.test.ts`
- `docs/checkpoints/phase-2-route-sizing-benchmark-summary.md`

## Database Migrations

None.

## Commands Run

```bash
npm.cmd test -- tests/unit/strategies.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

## Verification Result

- Focused strategy suite passed: 1 file, 25 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `eslint . --max-warnings=0`.
- Full test suite passed: 33 files, 397 tests.
- Production build passed and generated all current app and API routes.

## Strategy Test Result

- Benchmark family JSON now exposes route sizing profile evidence.
- Benchmark Markdown now exposes size candidates, selected size, and sizing ROI range.
- Benchmark CSV now exposes route sizing count, selected size, sizing ROI min/max, and profile columns.

## UI/Browser Verification

Not applicable. No UI route changed. Existing benchmark API and report outputs receive the additional sizing evidence through existing fields.

## Known Risks

- Route sizing summaries are only as reliable as the underlying fixture/source snapshot and still require live quote verification before execution.
- This checkpoint does not resolve the external Vercel blockers: missing GitHub deploy secrets and project live state.

## Next Checkpoint

Continue Phase 2 by adding more explicit spread-persistence/source-disagreement evidence, or resume deployment verification after GitHub/Vercel secrets are configured.

## Commit Hash

Code checkpoint commit: `8a4a0c70885dfecf321aa8f0466e348a427c21f5`

## Git Tag

`phase-2-route-sizing-benchmark-summary`
