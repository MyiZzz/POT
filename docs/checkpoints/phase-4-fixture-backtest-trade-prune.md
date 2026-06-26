# Phase 4 Fixture Backtest Trade Prune

- checkpoint name: phase-4-fixture-backtest-trade-prune
- phase: Phase 4 - Long-Term Quant Signals
- objective: Defensively prune stale persisted `backtest_trades` rows when the same fixture backtest run id is rewritten.
- commit hash: f1d75e97b7bef4c87f56b4a668dbde48ed3db789
- git tag: phase-4-fixture-backtest-trade-prune

## Completed Work

- Added stale child-row pruning to `persistBacktestWithClient`.
- Kept cleanup scoped to the current `run_id` and trade indexes outside the current result length.
- Returned `prunedTrades` from fixture backtest persistence, matching the quant backtest persistence result shape.
- Reused the stateful backtest trade fake for both fixture and quant backtest prune regressions.
- Added a defensive self-healing test for an existing high-index stale trade row on the same fixture backtest run id.

## Changed Files

- `src/lib/db/researchStore.ts`
- `tests/unit/db.test.ts`

## Database Migrations

- None. The existing `(run_id, trade_index)` backtest trade identity supports the cleanup query.

## Commands Run

```bash
npm.cmd test -- tests/unit/db.test.ts -t "fixture backtest"
npm.cmd test -- tests/unit/db.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- src/lib/db/researchStore.ts tests/unit/db.test.ts | Select-String -Pattern "VERCEL_TOKEN|DATABASE_URL|POT_LOCAL_DATABASE_URL|password|secret|api[_-]?key|token|postgres://" -CaseSensitive:$false
```

## Verification Result

- Focused fixture backtest DB tests: 1 file passed, 2 tests passed.
- Full DB unit tests: 1 file passed, 51 tests passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 514 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan on code diff: no matches.

## Strategy Test Result

- Not a short-term strategy math change.
- Backtest persistence now verifies stale detail rows are removed when a persisted fixture run id has extra high-index trade rows.

## UI/Browser Verification

- Not required for this storage-layer cleanup change.

## Known Risks

- This is a defensive self-healing guard. Normal fixture backtest runs include a payload hash in the run id, so changed trade sets usually create a new run id.
- Vercel deployment work remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; likely candidates are remaining report/detail consistency checks or local Phase 1 verification blockers that do not require external credentials.
