# Phase 4 Backtest History Filter Validation

- checkpoint name: phase-4-backtest-history-filter-validation
- phase: Phase 4 - Long-Term Quant Signal Engine
- objective: Reject misspelled persisted backtest history filters before they can silently change warehouse target or run-type scope.
- commit hash: a87e6780ed05ece3ab5142ed80dd8f14ca80e296
- git tag: phase-4-backtest-history-filter-validation

## Completed Work

- Made `/api/backtest/history` reject unknown `target` / `dbTarget` values instead of silently falling back to `remote`.
- Made `/api/backtest/history` reject unknown history `runType` / `type` values instead of silently widening the report to all run types.
- Added regression coverage for typoed database targets and run types, including credential-redaction assertions.

## Changed Files

- `src/app/api/backtest/history/route.ts`
- `tests/unit/backtestApi.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/backtestApi.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- src/app/api/backtest/history/route.ts tests/unit/backtestApi.test.ts | Select-String -Pattern 'postgres(ql)?://[^\s"'']+|sk-[A-Za-z0-9]|VERCEL_TOKEN=|DATABASE_URL=|POT_LOCAL_DATABASE_URL='
```

## Verification Result

- Focused backtest API tests: 9 passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 497 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan: no matches.

## API Verification

- `/api/backtest/history?target=locla&limit=3` now returns `400` with `unknown_database_target`.
- `/api/backtest/history?runType=quantt&limit=3` now returns `400` with `unknown_backtest_run_type`.
- Valid JSON, Markdown, and CSV history/detail export behavior remains covered by the existing route tests.

## Known Risks

- Detail exports still ignore run-type filters because trade detail lookup is keyed by `runId`; this checkpoint only hardens history run-type filtering.
- Vercel deployment configuration remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; the next candidates are CLI quant backtest numeric validation and self-describing quant CSV/Markdown export metadata.
