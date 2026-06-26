# Phase 4 Quant Signal Prune

- checkpoint name: phase-4-quant-signal-prune
- phase: Phase 4 - Long-Term Quant Signals
- objective: Prune stale persisted `quant_signals` rows when the same quant run is rewritten with fewer signals.
- commit hash: b8124bfd678ce6ef2deaad03a882dc7cdf046a8d
- git tag: phase-4-quant-signal-prune

## Completed Work

- Added stale child-row pruning to `persistQuantSignalReportWithClient`.
- Kept the pruning scoped to the current `run_id` and the current report's signal ids.
- Returned `prunedSignals` from quant signal persistence so callers/tests can observe cleanup behavior.
- Added a stateful unit regression covering full run persist, reduced rerun persist, and idempotent rerun persist.

## Changed Files

- `src/lib/db/researchStore.ts`
- `tests/unit/db.test.ts`

## Database Migrations

- None. The existing `quant_signals.run_id` and `signal_id` fields support the cleanup query.

## Commands Run

```bash
npm.cmd test -- tests/unit/db.test.ts -t "quant signal"
npm.cmd test -- tests/unit/db.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- src/lib/db/researchStore.ts tests/unit/db.test.ts | Select-String -Pattern "VERCEL_TOKEN|DATABASE_URL|POT_LOCAL_DATABASE_URL|password|secret|api[_-]?key|token|postgres://" -CaseSensitive:$false
```

## Verification Result

- Focused quant signal DB tests: 1 file passed, 2 tests passed.
- Full DB unit tests: 1 file passed, 49 tests passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 512 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan on code diff: no matches.

## Strategy Test Result

- Not a short-term strategy math change.
- Quant persistence regression now verifies stale child rows are removed when a persisted run is overwritten with fewer signals.

## UI/Browser Verification

- Not required for this storage-layer cleanup change.

## Known Risks

- The cleanup query is intentionally minimal and relies on existing row identity. Add a dedicated `quant_signals(run_id)` index only if warehouse volume makes this delete measurably slow.
- Vercel deployment work remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; likely candidates are persisted backtest detail filter ordering or remaining Phase 4 verification blockers.
