# Phase 4 Quant Backtest Horizon Validation

- checkpoint name: phase-4-quant-backtest-horizon-validation
- phase: Phase 4 - Long-Term Quant Signal Engine
- objective: Reject invalid CLI quant replay horizon input before a credible-looking report can be generated or persisted.
- commit hash: c665e53206671c1c7fdaeb8536eaf39996326116
- git tag: phase-4-quant-backtest-horizon-validation

## Completed Work

- Changed `quant backtest --horizon-hours` to use the existing positive-integer argument validator.
- Returned a clean CLI error before loading market state, running replay logic, or attempting Postgres persistence.
- Added regression coverage for `--horizon-hours nope --persist-postgres --format json`.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- src/cli/index.ts tests/unit/cli.test.ts | Select-String -Pattern 'postgres(ql)?://[^\s"'']+|sk-[A-Za-z0-9]|VERCEL_TOKEN=|DATABASE_URL=|POT_LOCAL_DATABASE_URL='
```

## Verification Result

- Focused CLI tests: 70 passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 498 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan: no matches.

## CLI Verification

- `quant backtest --horizon-hours nope --persist-postgres --format json` now exits with status `1`.
- The failure message is `Invalid --horizon-hours: nope. Use a positive integer.`
- The failure path emits no `horizonHours`, `trades`, `persistResult`, database URL, or password content.

## Known Risks

- Other quant backtest numeric knobs still follow their existing bounded/fallback behavior; this checkpoint only changes `--horizon-hours`.
- Vercel deployment configuration remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; the next known candidate is self-describing quant CSV/Markdown export metadata.
