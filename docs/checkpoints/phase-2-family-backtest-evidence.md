# Checkpoint: phase-2-family-backtest-evidence

## Phase

Phase 2: Short-Term Arbitrage Engine

## Objective

Attach honest family-level backtest and drawdown evidence to strategy benchmarks so experimental strategies can be evaluated without being promoted into the main ranking prematurely.

## Completed Work

- Changed fixture strategy backtests from global top-only sampling to family-balanced sampling.
- Added configurable backtest sampling controls: scan top, minimum ROI, minimum liquidity, max trades per window, and max trades per strategy type.
- Added benchmark drawdown evidence fields for status, evidence source, window, trade count, win rate, net ROI, max drawdown, and reason.
- Connected `benchmark strategies` to a fresh fixture family-balanced backtest by default.
- Added `--no-backtest-evidence` for benchmark runs that need pure current-snapshot benchmarking.
- Expanded Markdown and CSV benchmark exports with drawdown/backtest evidence fields.
- Kept experimental strategy recommendations conservative: backtest coverage can support `watch`, but missing current candidates or failed promotion gates still reject.
- Added unit coverage proving quadrilateral backtest coverage and multi-hop no-trade coverage are reported separately.

## Changed Files

- `docs/checkpoints/phase-2-family-backtest-evidence.md`
- `src/cli/index.ts`
- `src/lib/simulation/backtest.ts`
- `src/lib/strategies/benchmarks.ts`
- `src/lib/reports/benchmarkCsv.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/backtest.test.ts`
- `tests/unit/strategies.test.ts`

## Runtime Data Updated

The verifier run refreshed the active market cache through `--refresh-cache`.

- Cache status: `fresh`
- Cache refresh timestamp: `2026-06-11T12:39:42.343Z`
- Postgres rows written: no
- Tracked repository data files changed: no

## Database Migrations

None.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/backtest.test.ts tests/unit/strategies.test.ts tests/unit/cli.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- backtest --format json
npm.cmd --silent run cli -- benchmark strategies --top 50 --min-roi 0.02 --min-liquidity 10 --format json
npm.cmd --silent run cli -- benchmark strategies --top 50 --min-roi 0.02 --min-liquidity 10 --format markdown
npm.cmd --silent run cli -- benchmark strategies --top 50 --min-roi 0.02 --min-liquidity 10 --format csv
npm.cmd --silent run cli -- phase verify --refresh-cache --production-url https://pot-puce-seven.vercel.app --proxy http://127.0.0.1:7890 --include-unit-tests --format json
git diff --check
```

## Verification Result

- Targeted unit tests passed: 3 files, 24 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 15 files, 149 tests.
- Production build passed.
- Backtest CLI passed and produced family-balanced fixture evidence.
- Benchmark JSON, Markdown, and CSV exports passed with drawdown evidence fields.
- Phase verifier with cache refresh, production evidence, and unit-test evidence: 16 pass, 1 warning, 3 blocked.
- Expanded verifier unit evidence passed: 5 files, 82 tests.
- `market_scope_coverage` passed.
- `asset_metadata_coverage` passed.
- `production_deployment_smoke` was warning because endpoints responded but Phase 1 still has external production blockers.
- Remaining Phase verifier blockers: `remote_sync_audit`, `local_sync_audit`, and `cron_readiness`.

## Data Verification

- Final Phase verifier generated at: `2026-06-11T12:40:08.970Z`.
- Market snapshots: 1129.
- Exchange pairs: 3088.
- Raw samples: 29.
- Latest snapshot hour: `2026-06-11T12:00:00.000Z`.
- Latest snapshot hash: `2e6611a67d6b38e74d297d7bb99bff1caf7708f770c296c8a9982155dca4fc1b`.
- Asset rows: 1129.
- Unique canonical asset ids: 1129.
- Subcategory rows: 1072/1129 (95%).
- Icon URLs: 1129/1129 (100%).
- Metadata rows: 1129/1129.
- First seen rows: 1129/1129.
- Last seen rows: 1129/1129.
- Production Phase 1 blockers: `DATABASE_URL`, `remote sync not_configured`, `local sync not_configured`, and `Vercel Pro plan for hourly cron`.

## Strategy Backtest Evidence

- Backtest window: `2026-06-07T06:00:00.000Z` -> `2026-06-07T10:00:00.000Z`.
- Strategy trades generated: 13.
- Strategies rejected by selection capacity: 7.
- Overall total net ROI: 2.83%.
- Overall max drawdown: 0%.
- By-type trade coverage:
  - `recipe_3_to_1`: 4 trades, win rate 100%, net ROI 55.98%.
  - `cross_currency_flip`: 4 trades, win rate 100%, net ROI 14.87%.
  - `triangular`: 4 trades, win rate 100%, net ROI 22.82%.
  - `quadrilateral`: 1 trade, win rate 100%, net ROI 1.89%.
  - `multi_hop`: 0 trades, reported as `no_backtest_trades`.

## Strategy Benchmark Evidence

- Benchmark generated at: `2026-06-11T12:39:42.343Z`.
- Total benchmark candidates: 50.
- Triangular candidates: 1.
- Current quadrilateral candidates: 0.
- Quadrilateral drawdown evidence: `backtested`, 1 trade, max drawdown 0%, win rate 100%, evidence source `fixture_family_balanced`.
- Multi-hop drawdown evidence: `no_backtest_trades`, 0 trades, evidence source `fixture_family_balanced`.
- Benchmark notes explicitly state that experimental families remain separate from baseline promotion until persistence and fill-risk are verified.

## UI / Browser Verification

No UI code changed. The visible behavior is affected through CLI benchmark exports and any UI/API consumers that read the benchmark report shape.

## Production Deployment Verification

To be recorded after the connected Vercel production deployment completes.

## Known Risks

- Phase 1 production readiness remains blocked by external database and cron requirements.
- The attached strategy-family backtest evidence is fixture-based and meant for research gating, not live profit claims.
- Current live benchmark data had no quadrilateral or multi-hop candidates after filters; quadrilateral coverage comes from fixture family-balanced replay, and multi-hop remains unproven.
- Experimental strategy families still need persistence evidence and broader historical windows before promotion.
- The benchmark and backtest outputs remain analysis-only. They do not automate game input, clicking, order placement, or trading.

## Next Checkpoint

Continue Phase 2 by adding persistence-window evidence for experimental strategies or by surfacing benchmark/backtest evidence in scanner strategy details.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-2-family-backtest-evidence-prod`
