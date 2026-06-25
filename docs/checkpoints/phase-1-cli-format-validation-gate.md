# Phase 1 CLI Format Validation Gate

- checkpoint name: phase-1-cli-format-validation-gate
- phase: Phase 1 - Postgres Data Foundation
- objective: Make local automation fail fast when an unsupported CLI output format is requested.
- commit hash: 56b9edd9142d73fc440b2c06e079b3081a378037
- git tag: phase-1-cli-format-validation-gate

## Completed Work

- Added early validation for `--format` after help handling and before command execution.
- Preserved existing help behavior for `--help` and group-specific help requests.
- Kept valid `markdown`, `json`, and `csv` behavior unchanged.
- Added CLI regression coverage for `data audit --local --format jsn`.
- Added CLI regression coverage for `phase verify --local-only --format jsn`, ensuring the expensive verifier does not run.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/cli.test.ts -t "rejects unknown output formats"
npm.cmd test -- tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
```

## Verification Result

- Focused CLI format test: passed.
- Full CLI test file: 63 passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 479 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan on changed diff: no matches.

## Strategy Test Result

- Not strategy-specific.

## UI/Browser Verification

- Not applicable.

## Known Risks

- Missing `--format` values now fail as `Unknown format: (missing).`
- GitHub push is pending because DNS resolution for `github.com` failed during this local run.
- Vercel deployment configuration remains intentionally deferred until the local goal work is complete.

## Next Checkpoint

- Retry GitHub push when network/DNS recovers, then inspect GitHub Actions up to the known deferred Vercel configuration gate.
