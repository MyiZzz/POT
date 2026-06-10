# Checkpoint: phase-2-strategy-wear-benchmark

## Phase

Phase 2: Short-Term Arbitrage Engine

## Objective

Make strategy research benchmarks report average wear by family and add direct verification for fee, slippage, stale-data, source-disagreement, and volatility wear calculations.

## Completed Work

- Added `averageTotalWearEx` to each strategy benchmark family.
- Rendered average wear in benchmark Markdown reports.
- Added `average_total_wear_ex` to benchmark CSV output.
- Added a focused unit test for `calculateWear` covering gold cost, slippage, stale data, source disagreement, volatility, and total wear.
- Extended strategy benchmark tests to assert nonzero family wear and exported wear columns.

## Changed Files

- `src/lib/strategies/benchmarks.ts`
- `src/lib/reports/markdown.ts`
- `src/lib/reports/benchmarkCsv.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

None. This checkpoint only changes strategy research reporting and tests.

## Commands Run

```bash
npm.cmd test -- tests/unit/strategies.test.ts
npm.cmd --silent run cli -- benchmark strategies --top 20 --format markdown
npm.cmd --silent run cli -- benchmark strategies --top 20 --format csv
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd --silent run cli -- phase verify --include-unit-tests --format json
npm.cmd run build
git diff --check
git diff -- src/lib/strategies/benchmarks.ts src/lib/reports/benchmarkCsv.ts src/lib/reports/markdown.ts tests/unit/strategies.test.ts | Select-String -Pattern 'postgres://[^\s]|POSTGRES://[^\s]|eyJ[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9]{20,}|BEGIN .*PRIVATE KEY|VERCEL_TOKEN=' -CaseSensitive
```

## Verification Result

- Targeted strategy tests passed: 1 file and 19 tests.
- Benchmark Markdown output included the `avg wear` column.
- Benchmark CSV header included `average_total_wear_ex`.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `eslint . --max-warnings=0`.
- Full test suite passed: 10 files and 101 tests.
- Phase 1 verifier rechecked at 9 pass, 0 warning, and 3 blocked after a transient live refresh fluctuation.
- Production build passed and generated all current app and API routes.
- `git diff --check` passed with only Windows LF-to-CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values in the implementation diff.

## Data Verification

- `data refresh --dry-run --format json` rechecked during the transient verifier investigation and reported 1129 market snapshots, 1400 exchange pairs, 29 raw samples, and source statuses `poe2scout: degraded`, `poe_ninja: ok`, `poe2db: ok`.
- Remote warehouse sync remains blocked because `DATABASE_URL` is not configured.
- Local warehouse sync remains blocked because `POT_LOCAL_DATABASE_URL` is not configured.
- Protected hourly cron readiness remains blocked by missing production database configuration and the Vercel hourly cron plan requirement.

## Strategy Test Result

- Fee and wear calculations now have direct unit evidence for every current wear component.
- Strategy benchmark families now expose average wear alongside ROI, fill risk, liquidity, and false-positive proxy.
- Existing graph route, route dust, graph audit, benchmark, scanner filter, and lookup tests still pass.

## UI / Browser Verification

No UI change. `npm.cmd run build` verified the app and API route graph compiles.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- This checkpoint does not change strategy ranking or execution math beyond adding family-level benchmark reporting.
- Live connected warehouse checks remain unverified until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.
- Hourly Vercel Cron remains blocked by the current deployed cron schedule and plan capability.

## Next Checkpoint

Continue Phase 2 by tightening fill-risk, liquidity, no-look-ahead backtest, and baseline-versus-experimental promotion evidence.

## Commit Hash

Recorded by the git commit and production tag for this checkpoint.

## Git Tag

`phase-2-strategy-wear-benchmark-prod`
