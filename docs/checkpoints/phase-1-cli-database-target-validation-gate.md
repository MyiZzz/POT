# Phase 1 CLI Database Target Validation Gate

- checkpoint name: phase-1-cli-database-target-validation-gate
- phase: Phase 1 - Postgres Data Foundation
- objective: Make invalid CLI database targets fail through clean stdout output before database/report work starts.
- commit hash: b6116e12e51411ed879cb87da4ac2125f3f612ba
- git tag: phase-1-cli-database-target-validation-gate

## Completed Work

- Added early CLI validation for invalid `--db-target` values.
- Added early CLI validation for `sync pull --from` database target values.
- Kept `--from` validation scoped to `sync pull` so unrelated date/window options are not reinterpreted.
- Preserved existing help handling and valid `remote` / `local` behavior.
- Added regression coverage that invalid targets return exit 1 through stdout with empty stderr.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/cli.test.ts -t "rejects unknown database targets"
npm.cmd test -- tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
```

## Verification Result

- Focused CLI database-target test: passed.
- Full CLI test file: 64 passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 481 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan on changed diff: no matches.

## Strategy Test Result

- Not strategy-specific.

## UI/Browser Verification

- Not applicable.

## Known Risks

- Missing `--db-target` values now fail as `Unknown database target: (missing).`
- Vercel deployment configuration remains intentionally deferred until the local goal work is complete.

## Next Checkpoint

- Continue local Phase 1/2 hardening; push this checkpoint and retry pending tag pushes when the network is stable.
