# Checkpoint: phase-2-benchmark-api-exports

## Phase

Phase 2: strategy research reporting and production verification.

## Objective

Expose strategy benchmark research reports through the Web API in the same machine-readable and reader-readable formats already available in the CLI, then prove the exports in production smoke.

## Completed Work

- Added `format=markdown` / `format=md` support to `/api/strategies/benchmark`.
- Added `format=csv` support to `/api/strategies/benchmark`.
- Kept JSON as the default API response.
- Added content-type and attachment headers for benchmark Markdown and CSV exports.
- Extended production smoke to verify benchmark Markdown and CSV report exports with lightweight `backtest=false` probes.
- Updated strategy benchmark and production smoke unit tests.
- Documented the API formats in `docs/algorithms.md` and the new smoke probes in `docs/deployment.md`.

## Changed Files

- `docs/algorithms.md`
- `docs/checkpoints/phase-2-benchmark-api-exports.md`
- `docs/deployment.md`
- `src/app/api/strategies/benchmark/route.ts`
- `src/lib/ingestion/productionSmoke.ts`
- `tests/unit/productionSmoke.test.ts`
- `tests/unit/strategies.test.ts`

## Runtime Data Updated

No runtime market data was intentionally changed by this checkpoint.

## Database Migrations

None.

This checkpoint only changes read-only benchmark report exports and smoke verification.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/strategies.test.ts
npm.cmd --silent test -- tests/unit/strategies.test.ts tests/unit/productionSmoke.test.ts
npm.cmd --silent run cli -- benchmark strategies --top 50 --min-roi 0.02 --min-liquidity 10 --format markdown
npm.cmd --silent run cli -- benchmark strategies --top 50 --min-roi 0.02 --min-liquidity 10 --format csv
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
git diff --check
git diff -- . | Select-String -Pattern 'postgres://|postgresql://|sk-[A-Za-z0-9]|xox[baprs]-|gh[pousr]_[A-Za-z0-9]|vercel_[A-Za-z0-9]|DATABASE_URL\\s*='
```

## Verification Result

- Strategy benchmark API tests passed: `tests/unit/strategies.test.ts` passed 22 tests.
- Strategy plus production smoke tests passed: 2 files, 27 tests.
- CLI benchmark Markdown exited `0` and rendered `# Strategy Benchmark`, baseline `triangular`, and research notes.
- CLI benchmark CSV exited `0` and rendered columns including `promotion_gate_failures`.
- Full unit suite passed: 18 files, 179 tests.
- Typecheck passed.
- Lint passed.
- Production build passed and route table included `/api/strategies/benchmark`.
- `git diff --check` passed.
- Diff secret scan only reported Git line-ending warnings; no credential URLs or tokens were introduced.

## Strategy Test Result

- `/api/strategies/benchmark` now has unit coverage for JSON, Markdown, and CSV output.
- Markdown export is verified to include `# Strategy Benchmark` and `## Research Notes`.
- CSV export is verified to include `promotion_gate_failures` and current experimental family rows.
- Existing strategy tests still cover route math, graph cycle validity, playbook consistency, benchmark exports, persistence evidence, promotion gates, and scanner filters.

## UI / Browser Verification

No browser UI changed. `npm.cmd --silent run build` verified the app and API route graph.

## Known Risks

- Benchmark API exports are read-only research artifacts; they do not promote experimental families by themselves.
- Production Phase 1 warehouse readiness remains blocked until `DATABASE_URL` and sync targets are configured.
- Smoke uses `backtest=false` for benchmark export probes to keep deployment checks lightweight; full family backtest evidence remains covered by CLI and unit tests.

## Next Checkpoint

Deploy this API export update, then verify production `/api/strategies/benchmark?format=markdown`, `/api/strategies/benchmark?format=csv`, production smoke, and Phase 1 verification.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-2-benchmark-api-exports-prod`
