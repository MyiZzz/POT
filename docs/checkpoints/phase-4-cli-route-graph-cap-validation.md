# Phase 4 CLI Route Graph Cap Validation

- checkpoint name: phase-4-cli-route-graph-cap-validation
- phase: Phase 4 - Long-Term Quant Signal Engine
- objective: Reject invalid CLI route graph cap values before reports, cached strategies, or persistence attempts can be generated with widened defaults.
- commit hash: fd95cdac6d196bdd0fdd848cbcd939526d7b4ad2
- git tag: phase-4-cli-route-graph-cap-validation

## Completed Work

- Added error-aware positive-integer parsing for `--graph-max-edges` and `--graph-max-outgoing`.
- Applied the shared graph cap validation to `scan`, `benchmark strategies`, `report graph-audit`, and the default `report` command.
- Moved graph cap validation before market-state loading, refreshes, latest-strategy writes, and Postgres persistence attempts.
- Added CLI regression coverage for invalid graph caps in both a read-only report path and a write-capable scan path.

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

- Focused CLI tests: 73 passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 502 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan: no matches.

## CLI Verification

- `report graph-audit --graph-max-edges nope --graph-max-outgoing 2 --format json` now exits with status `1`.
- `scan --graph-max-outgoing nope --persist-postgres --format json` now exits with status `1`.
- Failure paths emit no `graphAudit`, `strategies`, `persistResult`, database URL, or password content.

## Known Risks

- The older `optionalPositiveIntegerArg` remains in use for `sync pull --raw-sample-limit`; this checkpoint only hardens route graph cap controls.
- Vercel deployment configuration remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; the next known candidate is preserving replay controls in `/backtest` drilldown links.
