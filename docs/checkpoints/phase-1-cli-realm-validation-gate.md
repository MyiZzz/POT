# Phase 1 CLI Realm Validation Gate

- checkpoint name: phase-1-cli-realm-validation-gate
- phase: Phase 1 - Postgres Data Foundation
- objective: Reject unsupported CLI `--realm` values before source fetches, cache writes, or Postgres persistence can produce mixed or impossible realm data.
- commit hash: fc1343a6704e49fe272ef675d02242a7449fdc51
- git tag: phase-1-cli-realm-validation-gate

## Completed Work

- Added a CLI `--realm` validator using the current supported realm from `DEFAULT_REALM`.
- Rejected unsupported realm values before source validation, data refresh, scan, report, backtest, or persistence paths run.
- Preserved existing default behavior when `--realm` is omitted.
- Added regression coverage for `data refresh --dry-run --realm poe1 --format json`.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/cli.test.ts
npm.cmd --silent run cli -- data refresh --dry-run --realm poe1 --format json
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- src/cli/index.ts tests/unit/cli.test.ts | Select-String -Pattern 'postgres://|postgresql://|DATABASE_URL=|POT_LOCAL_DATABASE_URL=|api[_-]?key=|secret=|token=|password=' -CaseSensitive:$false
```

## Verification Result

- Focused CLI tests: 69 passed.
- Manual invalid realm CLI repro: exit 1 with `Unknown realm: poe1. Supported realms: poe2.`
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 494 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan: no matches.

## Strategy Test Result

- Not strategy-math specific.

## UI/Browser Verification

- Not applicable.

## Known Risks

- The project currently supports only `poe2`; adding another realm later requires extending the supported realm list and source adapters deliberately.
- Vercel deployment configuration remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Fix the `/backtest` page `maxWindows` lower-bound mismatch so page state and quant backtest API/export state agree.
