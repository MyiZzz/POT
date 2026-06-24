# Phase 1 Local Verify Default Unit Evidence

Date: 2026-06-25
Phase: Phase 1
Git tag: `phase-1-local-verify-default-unit-evidence`
Code commit: `e767bfe1158c410dec5f75cff91afb85722c9478`

## Objective

Make the local Phase 1 verifier run the bounded Phase 1 unit evidence by default so local checkpointing no longer depends on remembering an extra `--include-unit-tests` flag.

## Completed Work

- Updated `phase verify --local-only` to run the existing bounded Phase 1 unit suite by default.
- Preserved full-scope behavior: `phase verify` still requires `--include-unit-tests` before running unit evidence.
- Updated local database preflight guidance so the local verify command no longer includes `--include-unit-tests`.
- Updated Phase 1 verification action items and deployment documentation to show the shorter local verify command.
- Used two read-only agents to confirm the verifier cutover and re-check the external Vercel blocker.

## Changed Files

- `src/cli/index.ts`
- `src/lib/ingestion/phase1Verification.ts`
- `tests/unit/cli.test.ts`
- `tests/unit/phaseVerification.test.ts`
- `docs/deployment.md`

## Database Migrations

- None

## Commands Run

- `npm.cmd test -- tests/unit/phaseVerification.test.ts tests/unit/cli.test.ts -t "local scoped phase verification|local database preflight|unit evidence"`
- `npm.cmd --silent run cli -- phase verify --local-only --format json`
- `git diff --check`
- `npm.cmd run typecheck`
- `npm.cmd run lint`
- `npm.cmd test`
- `npm.cmd run build`
- Changed-file secret keyword scan for the changed files.
- `git ls-files .env.local .env .vercel node_modules .next data/market-state.json data/latest-strategies.json data/latest-backtest.json`

## Verification Result

- Focused verifier/CLI regression passed: 1 file passed, 1 skipped, 3 tests passed, 94 skipped.
- Local phase verifier completed and reported 25 pass, 1 warning, and 1 blocked check.
- `idempotent_upsert_test` is now satisfied by default local unit evidence instead of remaining a warning.
- `git diff --check` passed.
- Typecheck passed.
- Lint passed.
- Full test suite passed: 35 files, 432 tests.
- Production build passed.
- Changed-file secret keyword scan found only the documented `POT_LOCAL_DATABASE_URL` environment variable name, not a real secret.
- Sensitive file check found no tracked local env, Vercel, build, dependency, or cache artifacts.

## Strategy Test Result

- Not applicable; this change affects Phase 1 verifier evidence collection and local checkpointing guidance.

## UI/Browser Verification

- Browser verification not run; this is CLI verifier behavior covered by focused tests, a real local verifier smoke, the full unit suite, and production build.

## Known Risks

- Local runtime readiness remains warning because Docker CLI is not installed on this machine.
- Local sync audit remains blocked until Docker/local Postgres and `POT_LOCAL_DATABASE_URL` are configured.
- Production deployment remains blocked by missing GitHub secret `VERCEL_TOKEN`; Vercel deployment will not start until that external secret exists.
- The refresh workflow is also failing against production with Vercel HTTP 402 `DEPLOYMENT_DISABLED`, which is an external project/account state.

## Next Checkpoint

- Continue implementing bounded local verifier and CLI/report improvements while the external Vercel secret, Vercel billing/project state, and local Postgres prerequisites are resolved.
