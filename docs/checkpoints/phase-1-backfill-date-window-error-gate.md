# Phase 1 Backfill Date Window Error Gate

- checkpoint name: phase-1-backfill-date-window-error-gate
- phase: Phase 1 - Postgres Data Foundation
- objective: Make invalid `data backfill --from/--to` windows fail through clean CLI output instead of top-level stderr.
- commit hash: 31ff106d4992b88ebd5afac9fe07144ce002095d
- git tag: phase-1-backfill-date-window-error-gate

## Completed Work

- Added a shared `parseHistoryBackfillWindow` helper for backfill date parsing and ordering.
- Kept `buildHistoryBackfillFromState` on the shared helper so CLI preflight and build behavior use the same validation.
- Added CLI preflight for invalid `data backfill --from/--to` values before loading market state.
- Preserved recoverable CLI behavior: exit 1, stdout message, empty stderr.
- Added regression coverage for invalid `--from` values and reversed date windows under `--format json`.

## Changed Files

- `src/lib/db/historyBackfill.ts`
- `src/cli/index.ts`
- `tests/unit/cli.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/cli.test.ts -t "invalid data backfill windows"
npm.cmd test -- tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
```

## Verification Result

- Focused CLI backfill-window test: passed.
- Full CLI test file: 65 passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 484 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan found only the existing test assertion word `password`, no credentials or secret values.

## Strategy Test Result

- Not strategy-specific.

## UI/Browser Verification

- Not applicable.

## Known Risks

- Backfill callers now share the same early date-window parser; invalid windows fail before market-state loading in the CLI.
- Vercel deployment configuration remains intentionally deferred until the local goal work is complete.

## Next Checkpoint

- Continue local-first Phase 1/2 hardening and defer Vercel configuration remediation until local checkpoints are complete.
