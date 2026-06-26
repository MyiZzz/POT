# Phase 4 Quant Backtest Trade Prune

- checkpoint name: phase-4-quant-backtest-trade-prune
- phase: Phase 4 - Long-Term Quant Signals
- objective: Prune stale persisted `backtest_trades` rows when the same quant backtest run is rewritten with fewer trades.
- commit hash: ac18dd49993eed904246fc09c098b7bc2d8d83d1
- git tag: phase-4-quant-backtest-trade-prune

## Completed Work

- Added stale child-row pruning to `persistQuantBacktestWithClient`.
- Kept the cleanup scoped to the current quant backtest `run_id` and trade indexes outside the current report length.
- Returned `prunedTrades` from quant backtest persistence so tests can observe cleanup behavior.
- Added a stateful unit regression covering full run persist, reduced rerun persist, and idempotent rerun persist.

## Changed Files

- `src/lib/db/researchStore.ts`
- `tests/unit/db.test.ts`

## Database Migrations

- None. The existing `(run_id, trade_index)` backtest trade identity supports the cleanup query.

## Commands Run

```bash
npm.cmd test -- tests/unit/db.test.ts -t "quant backtest"
npm.cmd test -- tests/unit/db.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- src/lib/db/researchStore.ts tests/unit/db.test.ts | Select-String -Pattern "VERCEL_TOKEN|DATABASE_URL|POT_LOCAL_DATABASE_URL|password|secret|api[_-]?key|token|postgres://" -CaseSensitive:$false
```

## Verification Result

- Focused quant backtest DB tests: 1 file passed, 2 tests passed.
- Full DB unit tests: 1 file passed, 50 tests passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 513 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan on code diff: no matches.
- Note: the first full test attempt hit the tool timeout at 184 seconds; it was rerun with a 10 minute timeout and passed.

## Strategy Test Result

- Not a short-term strategy math change.
- Quant backtest persistence now verifies stale trade detail rows are removed when a persisted quant run is overwritten with fewer trades.

## UI/Browser Verification

- Not required for this storage-layer cleanup change.

## Known Risks

- This intentionally does not change fixture backtest persistence. Fixture backtest run ids include a payload hash, so changing trade count creates a new run id rather than rewriting the same run.
- Vercel deployment work remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; likely candidates are remaining Phase 4 report/detail consistency checks or local Phase 1 verification blockers that do not require external credentials.
