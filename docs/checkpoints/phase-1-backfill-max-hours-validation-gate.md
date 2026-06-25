# Phase 1 Backfill Max-Hours Validation Gate

- checkpoint name: phase-1-backfill-max-hours-validation-gate
- phase: Phase 1 - Postgres Data Foundation
- objective: Reject invalid `data backfill --max-hours` values through clean CLI output instead of silently falling back to the default 744-hour safety limit.
- commit hash: 707fdbaf6c2bc74432a0c860419b9a518494fdd5
- git tag: phase-1-backfill-max-hours-validation-gate

## Completed Work

- Added a CLI-side positive integer parser for arguments that need strict local validation.
- Validated `data backfill --max-hours` before market-state loading and before any backfill build/persist path.
- Preserved default max-hours behavior when `--max-hours` is omitted.
- Added regression coverage for `--max-hours nope` returning exit 1, empty stderr, and no backfill report payload.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/cli.test.ts
npm.cmd --silent run cli -- data backfill --from 2026-06-18 --to 2026-06-19 --max-hours nope --format json
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- src/cli/index.ts tests/unit/cli.test.ts | Select-String -Pattern 'postgres://|postgresql://|DATABASE_URL=|POT_LOCAL_DATABASE_URL=|api[_-]?key=|secret=|token=|password=' -CaseSensitive:$false
```

## Verification Result

- Focused CLI tests: 68 passed.
- Manual invalid max-hours CLI repro: exit 1 with `Invalid --max-hours: nope. Use a positive integer.`
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 493 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan found only a `postgres://` anti-leak assertion, no credential values.

## Strategy Test Result

- Not strategy-math specific.

## UI/Browser Verification

- Not applicable.

## Known Risks

- This checkpoint validates only `data backfill --max-hours`; other CLI numeric parameters still use their existing command-specific fallback or clamp behavior.
- Vercel deployment configuration remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Fix the `/backtest` page `maxWindows` lower-bound mismatch so page state and quant backtest API/export state agree.
