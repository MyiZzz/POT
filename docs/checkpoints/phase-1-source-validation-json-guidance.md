# Phase 1 Checkpoint: Source Validation JSON Guidance

## Phase

Phase 1 - Postgres Data Foundation

## Objective

Make `sources validate --format json` return a machine-friendly report with source rows, status counts, action items, and next commands instead of a bare source health array.

## Completed Work

- Added a CLI-layer source validation JSON report.
- Added status summary counts for `ok`, `degraded`, `down`, and `disabled` sources.
- Added action items and next commands to JSON source validation output.
- Preserved Markdown and CSV source validation output behavior.
- Added CLI coverage proving JSON output is a report object, not a bare array.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-1-source-validation-json-guidance.md`

## Database Migrations

None.

This checkpoint changes CLI JSON reporting and tests only. It does not alter migration SQL, apply migrations, start Docker, write Postgres rows, run Vercel commands, or push git commits.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/cli.test.ts tests/unit/sourceReports.test.ts
npm.cmd run typecheck
npm.cmd --silent run cli -- sources validate --format json
git diff --check
npm.cmd run lint
npm.cmd --silent test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --refresh-cache --include-unit-tests --format json
```

## Verification Result

- Focused CLI/source report tests passed:
  - 2 files
  - 39 tests
- TypeScript passed:
  - `next typegen`
  - `tsc --noEmit`
- Source validation JSON spot-check passed:
  - output was an object report, not a JSON array
  - `sourceCount` was 7
  - summary total was 7
  - action item count was 4
  - output included `npm run cli -- sources validate --format markdown`
  - output included `npm run cli -- data refresh --dry-run --format markdown`
  - output did not include `postgres://` or `password`
- Lint passed:
  - `eslint . --max-warnings=0`
- Full unit suite passed:
  - 31 files
  - 320 tests
- Production build passed:
  - Next.js compiled successfully
  - route generation completed
- `git diff --check` passed with only Git line-ending warnings for touched text files.

Local-only verifier:

- command: `npm.cmd --silent run cli -- phase verify --local-only --refresh-cache --include-unit-tests --format json`
- scope: `local`
- ok: `false`
- passed: 16
- warnings: 1
- blocked: 1
- remaining warning: `local_runtime_readiness`
- remaining blocker: `local_sync_audit`
- blocker cause: `POT_LOCAL_DATABASE_URL` is not configured
- runtime warning cause: Docker CLI is not available on `PATH`

## UI / Browser Verification

Not run.

This checkpoint only changes CLI JSON reporting and tests. It does not change runtime UI, routes, components, CSS, or browser behavior.

## Data Verification

- No `.env.local` content was inspected.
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

- This checkpoint intentionally changes `sources validate --format json` from a bare array to an object report.
- CSV remains the stable tabular export for source health rows.
- Source validation still depends on live source availability when run from the CLI.
- Docker is still not installed or not on `PATH` in this environment, so local compose validation and local Postgres startup remain externally blocked here.
- The local-only verifier still cannot pass until `POT_LOCAL_DATABASE_URL` is configured and the local warehouse is migrated.
- Full production verification was not run because Vercel and production checks are deferred.

## Next Checkpoint

Continue local Phase 1 hardening that does not require Docker, credentials, production deployment, or Vercel access. When Docker and local database credentials are available, run local preflight, migrate the local warehouse, persist a local refresh or backfill, and rerun `phase verify --local-only --refresh-cache --include-unit-tests`.

## Commit Hash

`3a3a7f1b7247875d55d37622dece8dea4f252362`

## Git Tag

`phase-1-source-validation-json-guidance`
