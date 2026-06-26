# Phase 4 CLI Backtest Run Type Validation

- checkpoint name: phase-4-cli-backtest-run-type-validation
- phase: Phase 4 - Long-Term Quant Signal Engine
- objective: Reject misspelled persisted backtest run-type filters before CLI reports silently widen to all run types.
- commit hash: ac5d8b32b06c56360cce0fa4169503689d0b3474
- git tag: phase-4-cli-backtest-run-type-validation

## Completed Work

- Made `report backtests --run-type` / `--type` return an explicit validation error for unknown values.
- Preserved valid `backtest` and `quant-backtest` filters and the no-filter all-runs behavior.
- Added CLI regression coverage for `--run-type quantt --format json`.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd --silent run cli -- report backtests --run-type quantt --limit 5 --format json
npm.cmd test -- tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- src/cli/index.ts tests/unit/cli.test.ts | Select-String -Pattern 'postgres(ql)?://[^\s"'']+|sk-[A-Za-z0-9]|VERCEL_TOKEN=|DATABASE_URL=|POT_LOCAL_DATABASE_URL='
```

## Verification Result

- Reproduced prior behavior: invalid `--run-type quantt` previously exited `0` and widened history scope.
- Focused CLI tests: 71 passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 500 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan: no matches.

## CLI Verification

- `report backtests --run-type quantt --limit 5 --format json` now exits with status `1`.
- The failure message is `Invalid --run-type/--type: quantt. Use backtest or quant-backtest.`
- The failure path emits no `runs`, `runType`, database URL, or password content.

## Known Risks

- Detail reports still ignore run type because detail lookup is keyed by run id; this checkpoint only validates the run-type filter before history reports.
- Vercel deployment configuration remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; the next known candidates are route graph cap CLI validation and `/backtest` replay drilldown link preservation.
