# Phase 2 Strategy Benchmark Graph Caps

Date: 2026-06-24
Phase: Phase 2
Git tag: `phase-2-strategy-benchmark-graph-caps`
Code commit: `3fece3f213577da58a78e8d8ead177aa1458b056`

## Objective

Make strategy benchmark reports use and disclose the same route graph cap controls as strategy scans and manual reports.

## Completed Work

- Added `--graph-max-edges` and `--graph-max-outgoing` support to `benchmark strategies`.
- Passed benchmark graph caps through the CLI evidence builder into strategy scanning.
- Added benchmark report metadata and notes that disclose active graph caps.
- Updated CLI usage and README guidance.
- Added regression coverage for benchmark graph cap evidence.

## Changed Files

- `README.md`
- `src/cli/index.ts`
- `src/lib/strategies/benchmarkEvidence.ts`
- `src/lib/strategies/benchmarks.ts`
- `tests/unit/cli.test.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

- None

## Commands Run

- `npm.cmd test -- tests/unit/strategies.test.ts`
- `npm.cmd test -- tests/unit/cli.test.ts -t "documents source health CSV output in CLI usage"`
- `npm.cmd test -- tests/unit/cli.test.ts -t "renders top-level CLI help as a successful command"`
- `npm.cmd --silent run cli -- benchmark strategies --top 20 --graph-max-edges 30 --graph-max-outgoing 3 --no-backtest-evidence --format json`
- `npm.cmd run typecheck`
- `npm.cmd run lint`
- `git diff --check`
- `npm.cmd test`
- `npm.cmd run build`
- `git ls-files .env.local .env .vercel node_modules .next data/market-state.json data/latest-strategies.json data/latest-backtest.json`

## Verification Result

- Strategy unit tests passed: 27 tests.
- Targeted CLI usage tests passed.
- Full test suite passed: 33 files, 414 tests.
- Production build passed.
- Benchmark CLI smoke showed `maxEdges: 30`, `maxOutgoing: 3`, and a matching report note.
- Sensitive file check found no tracked local env, Vercel, build, dependency, or cache artifacts.
- Added-line secret keyword scan found no new secrets.

## Strategy Test Result

- Strategy benchmark reports now expose active graph breadth controls in machine-readable JSON and human-readable notes.

## UI/Browser Verification

- Not applicable; this change is CLI/report only.

## Known Risks

- Larger graph caps can increase benchmark runtime.
- Production deployment remains blocked by missing external Vercel/GitHub configuration.

## Next Checkpoint

- Continue Phase 2 report/benchmark alignment or resolve the missing `VERCEL_TOKEN` and scheduler billing/configuration blockers before expecting Vercel to turn green.
