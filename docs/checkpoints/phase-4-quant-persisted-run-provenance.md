# Phase 4 Quant Persisted Run Provenance

- checkpoint name: phase-4-quant-persisted-run-provenance
- phase: Phase 4 - Long-Term Quant Signals
- objective: Preserve quant scan and quant backtest filter provenance in persisted warehouse run payloads.
- commit hash: c7603b2f6b2488abec51e530998952d70facf0f4
- git tag: phase-4-quant-persisted-run-provenance

## Completed Work

- Added optional quant signal persist options so `quant_signal_runs.payload` can include the same filter context shown in CLI exports.
- Added optional quant backtest persist options so `backtest_runs.payload` can include the replay parameters used for the run.
- Updated `quant scan --persist-postgres` to persist category, family, label, and top provenance.
- Updated `quant backtest --persist-postgres` to persist category, family, label, top, horizon-hours, and max-windows provenance.
- Kept existing `DatabaseTarget` call signatures compatible for callers that do not pass provenance.

## Changed Files

- `src/cli/index.ts`
- `src/lib/db/researchStore.ts`
- `tests/unit/db.test.ts`

## Database Migrations

- None. The existing `quant_signal_runs.payload jsonb` and `backtest_runs.payload jsonb` fields store the added provenance.

## Commands Run

```bash
npm.cmd test -- tests/unit/db.test.ts -t "persists quant"
npm.cmd test -- tests/unit/cli.test.ts -t "quant"
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -U0 -- src/cli/index.ts src/lib/db/researchStore.ts tests/unit/db.test.ts | Select-String -Pattern "VERCEL_TOKEN|DATABASE_URL|POT_LOCAL_DATABASE_URL|password|secret|api[_-]?key|token|postgres://" -CaseSensitive:$false
```

## Verification Result

- Focused DB persistence tests: 1 file passed, 2 tests passed.
- Focused CLI quant tests: 1 file passed, 7 tests passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 511 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan on this diff: no matches.

## Strategy Test Result

- Not a short-term strategy math change.
- Quant persistence regression now verifies stored run payloads include `filters` for signal scans and `parameters` for quant backtests.

## UI/Browser Verification

- Not required for this storage/CLI provenance change.

## Known Risks

- `quant_signals` and `backtest_trades` child rows do not duplicate the run filters; reports should read provenance from the parent run payload.
- Quant run ids still derive from report timing and window context, not a hash of filter parameters. This is acceptable for current CLI runs because each run is generated at a new time; add a parameter hash only if immutable same-timestamp reruns become a real workflow.
- Vercel deployment configuration remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; likely candidates are stale persisted quant row pruning or persisted backtest detail filter ordering.
