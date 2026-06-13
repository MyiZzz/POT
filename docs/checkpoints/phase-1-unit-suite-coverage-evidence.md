# Phase 1 Checkpoint: Unit Suite Coverage Evidence

## Phase

Phase 1 - Postgres Data Foundation

## Objective

Make `phase verify --include-unit-tests` record not only Vitest pass counts, but also the bounded Phase 1 test files and the specific coverage areas they prove.

## Completed Work

- Added `PHASE1_UNIT_COVERAGE_NOTES` beside the bounded Phase 1 test file list.
- Included test file names and coverage notes in `Phase1UnitTestEvidence`.
- Added unit-suite coverage evidence to the `idempotent_upsert_test` verifier check when tests are executed.
- Reused the same coverage notes when the verifier is run without `--include-unit-tests`.
- Added test assertions proving executed unit evidence reports the test files and migration execution coverage.

## Changed Files

- `src/cli/index.ts`
- `src/lib/ingestion/phase1UnitSuite.ts`
- `src/lib/ingestion/phase1Verification.ts`
- `tests/unit/phaseVerification.test.ts`
- `docs/checkpoints/phase-1-unit-suite-coverage-evidence.md`

## Database Migrations

None.

This checkpoint changes verification evidence and reporting only. It does not alter migrations, apply migrations, start Docker, write Postgres rows, or call Vercel.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/phaseVerification.test.ts
npm.cmd --silent run cli -- phase verify --local-only --refresh-cache --include-unit-tests --format json
git diff --check
npm.cmd run typecheck
npm.cmd run lint
npm.cmd --silent test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --refresh-cache --include-unit-tests --format json
```

## Verification Result

- Focused Phase verifier tests passed:
  - 1 file
  - 21 tests
- TypeScript passed:
  - `next typegen`
  - `tsc --noEmit`
- Lint passed:
  - `eslint . --max-warnings=0`
- Full unit suite passed:
  - 30 files
  - 300 tests
- Production build passed:
  - Next.js compiled successfully
  - route generation completed
- `git diff --check` passed with only Git line-ending warnings for touched text files.

Local-only verifier:

- command: `npm.cmd --silent run cli -- phase verify --local-only --refresh-cache --include-unit-tests --format json`
- scope: `local`
- passed: 16
- warnings: 1
- blocked: 1
- unit-suite status: `pass`
- unit evidence includes bounded test file list: yes
- unit evidence includes migration execution coverage: yes
- remaining warning: `local_runtime_readiness`
- remaining blocker: `local_sync_audit`

Full verifier:

- command: `npm.cmd --silent run cli -- phase verify --refresh-cache --include-unit-tests --format json`
- scope: `full`
- passed: 16
- warnings: 2
- blocked: 3
- unit-suite status: `pass`
- unit evidence includes bounded test file list: yes
- unit evidence includes migration execution coverage: yes
- warnings:
  - `market_scope_coverage`
  - `local_runtime_readiness`
- blockers:
  - `remote_sync_audit`
  - `local_sync_audit`
  - `cron_readiness`

## UI / Browser Verification

Not run.

This checkpoint only changes CLI verification evidence and report rendering. It does not change runtime UI, routes, components, CSS, or browser behavior.

## Data Verification

- No `.env.local` content was read.
- No Docker command was run.
- No local Postgres container was started.
- No Postgres write was attempted.
- No migration was applied.
- No Vercel command was run.
- No git push was run.
- Phase verifier refreshes updated ignored local cache state only.

## Strategy Test Result

No strategy algorithm changed.

This checkpoint does not change route generation, ROI math, playbooks, scanner ranking, quant signal scoring, or backtest logic.

## Production Deployment Verification

Not run.

The current user instruction is to keep working locally and defer Vercel reconnection.

## Known Risks

- Full verifier currently reports `market_scope_coverage` as a warning after live cache refresh. This depends on current public source category coverage and should be rechecked on the next refresh.
- Docker is still not installed or not on `PATH` in this environment, so local compose validation and local Postgres startup remain externally blocked here.
- The local-only verifier still cannot pass until `POT_LOCAL_DATABASE_URL` is configured and the local warehouse is migrated.
- Full verification still cannot pass until `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and a refresh secret are configured.

## Next Checkpoint

When Docker is available, run `npm run db:local:config`, start local Postgres with `npm run db:local:up`, configure `POT_LOCAL_DATABASE_URL`, apply local migrations, persist a local refresh, and rerun `phase verify --local-only --refresh-cache --include-unit-tests`. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`bd98b132c096cb460ff3e4766cdfa08b76f4d48d`

## Git Tag

`phase-1-unit-suite-coverage-evidence`
