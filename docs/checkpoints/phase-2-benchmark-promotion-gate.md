# Checkpoint: phase-2-benchmark-promotion-gate

## Phase

Phase 2: Short-Term Arbitrage Engine

## Objective

Make strategy benchmark output record enough evidence to keep experimental route families separate from baselines until they clear explicit promotion criteria.

## Completed Work

- Added expected-edge notes for every strategy benchmark family.
- Added an explicit experimental promotion gate against the triangular baseline.
- Recorded promotion-gate thresholds and failures in JSON, Markdown, and CSV benchmark output.
- Added liquidity profile, fill-risk profile, capacity medians, freshness sensitivity, and drawdown-evidence status to benchmark families.
- Kept experimental quadrilateral and multi-hop strategies capped at `watch` or `reject`; they do not promote without passing the gate and later persistence/drawdown evidence.
- Updated strategy report Markdown research notes so hypothesis, expected edge, liquidity, fill risk, drawdown status, and recommendation reason are visible together.
- Expanded strategy tests to lock the benchmark evidence contract.

## Changed Files

- `docs/checkpoints/phase-2-benchmark-promotion-gate.md`
- `src/lib/strategies/benchmarks.ts`
- `src/lib/reports/markdown.ts`
- `src/lib/reports/benchmarkCsv.ts`
- `tests/unit/strategies.test.ts`

## Runtime Data Updated

The verifier run refreshed the active market cache through `--refresh-cache`.

- Cache status: `fresh`
- Cache refresh timestamp: `2026-06-11T12:00:45.452Z`
- Postgres rows written: no
- Tracked repository data files changed: no

## Database Migrations

None.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/strategies.test.ts
npm.cmd --silent run cli -- benchmark strategies --top 50 --min-roi 0.02 --min-liquidity 10 --format json
npm.cmd --silent run cli -- benchmark strategies --top 50 --min-roi 0.02 --min-liquidity 10 --format markdown
npm.cmd --silent run cli -- benchmark strategies --top 50 --min-roi 0.02 --min-liquidity 10 --format csv
npm.cmd --silent test -- tests/unit/strategies.test.ts tests/unit/cli.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --refresh-cache --production-url https://pot-puce-seven.vercel.app --proxy http://127.0.0.1:7890 --include-unit-tests --format json
git diff --check
```

## Verification Result

- Strategy unit tests passed: 1 file, 19 tests.
- Strategy plus CLI targeted tests passed: 2 files, 21 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 15 files, 149 tests.
- Production build passed.
- Phase verifier with cache refresh, production evidence, and unit-test evidence: 16 pass, 1 warning, 3 blocked.
- Expanded verifier unit evidence passed: 5 files, 82 tests.
- `market_scope_coverage` passed.
- `asset_metadata_coverage` passed.
- `production_deployment_smoke` was warning because endpoints responded but Phase 1 still has external production blockers.
- Remaining Phase verifier blockers: `remote_sync_audit`, `local_sync_audit`, and `cron_readiness`.

## Data Verification

- Final Phase verifier generated at: `2026-06-11T12:01:11.316Z`.
- Market snapshots: 1129.
- Exchange pairs: 3164.
- Raw samples: 29.
- Latest snapshot hour: `2026-06-11T12:00:00.000Z`.
- Latest snapshot hash: `f08f5599a376f5999cea3cbb221f271857e53492d46d94b4adf35d79f2992d52`.
- Asset rows: 1129.
- Unique canonical asset ids: 1129.
- Subcategory rows: 1072/1129 (95%).
- Icon URLs: 1129/1129 (100%).
- Metadata rows: 1129/1129.
- First seen rows: 1129/1129.
- Last seen rows: 1129/1129.
- Production Phase 1 blockers: `DATABASE_URL`, `remote sync not_configured`, `local sync not_configured`, and `Vercel Pro plan for hourly cron`.

## Strategy Benchmark Evidence

- JSON output now exposes `expectedEdge`, `liquidityProfile`, `fillRiskProfile`, `drawdownEvidence`, and `promotionGate`.
- Markdown output now exposes `gate failures` and `drawdown` columns plus research notes with expected edge, liquidity, fill, and drawdown text.
- CSV output now exposes expected edge, benchmark baseline, liquidity/fill profiles, capacity medians, high-risk count, freshness sensitivity, drawdown evidence, and promotion-gate fields.
- Quadrilateral sample evidence from the compact benchmark run:
  - expected edge: `A fourth exchange leg uncovers route-implied mispricing that triangles miss without exceeding fill-risk limits.`
  - liquidity profile: `No candidates survived filters.`
  - fill-risk profile: `No fill-risk evidence because no candidates survived filters.`
  - drawdown status: `required_not_run`
  - gate failures: `median ROI below triangular gate; average liquidity below gate; average fill probability below gate; high-risk share above gate`
  - recommendation: `reject`

## UI / Browser Verification

No UI code changed. The visible report behavior is affected through benchmark Markdown and CSV/JSON exports only.

## Production Deployment Verification

To be recorded after the connected Vercel production deployment completes.

## Known Risks

- Phase 1 production readiness remains blocked by external database and cron requirements.
- Experimental strategy families still need persistence and drawdown evidence before any future promotion.
- The benchmark promotion gate is a reporting and governance contract. It does not automate game input, clicking, order placement, or trading.
- Graph route search remains capacity-capped; low-retention graph audit warnings should be evaluated with backtests before widening search caps.

## Next Checkpoint

Continue Phase 2 by adding persistence/backtest evidence for experimental strategy families or by surfacing route benchmark evidence in the UI.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-2-benchmark-promotion-gate-prod`
