# Phase 1 Checkpoint: Data Refresh Dry-Run Persist Guidance

## Phase

Phase 1 - Postgres Data Foundation

## Objective

Make `data refresh --dry-run --persist-postgres` report Postgres persistence intent, target, skipped reason, action items, and next commands without writing cache files or Postgres rows.

## Completed Work

- Added a CLI-layer ingestion dry-run report wrapper that preserves the existing core dry-run summary.
- Added `persistRequested`, `persistTarget`, `persistResult`, `actionItems`, and `commands` to `data refresh --dry-run` JSON output.
- Added dry-run Markdown sections for persistence intent, action items, next commands, and skipped Postgres persist status.
- Kept the core `IngestionDryRunSummary` unchanged so Phase 1 verifier internals continue using the same dry-run evidence shape.
- Reused existing local/remote database target flags and skipped persistence guidance.
- Added CLI tests for remote JSON and local Markdown dry-run persistence guidance.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-1-data-refresh-dry-run-persist-guidance.md`

## Database Migrations

None.

This checkpoint changes CLI reporting only. It does not alter migration SQL, apply migrations, start Docker, write cache files through the tested dry-run path, write Postgres rows, run Vercel commands, or push git commits.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd --silent run cli -- data refresh --dry-run --persist-postgres --format json
npm.cmd --silent run cli -- data refresh --dry-run --persist-postgres --local --format markdown
git diff --check
npm.cmd run lint
npm.cmd --silent test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --refresh-cache --include-unit-tests --format json
```

## Verification Result

- Focused CLI tests passed:
  - 1 file
  - 35 tests
- TypeScript passed:
  - `next typegen`
  - `tsc --noEmit`
- Lint passed:
  - `eslint . --max-warnings=0`
- Full unit suite passed:
  - 30 files
  - 316 tests
- Production build passed:
  - Next.js compiled successfully
  - route generation completed
- `git diff --check` passed with only Git line-ending warnings for touched text files.

Data refresh dry-run JSON:

- command: `npm.cmd --silent run cli -- data refresh --dry-run --persist-postgres --format json`
- exit code: 0
- `dryRun` was `true`
- `localCacheWritten` was `false`
- `postgresWritten` was `false`
- `persistRequested` was `true`
- `persistTarget` was `remote`
- `persistResult.reason` was `DATABASE_URL is not configured.`
- output included `npm run cli -- data refresh --persist-postgres --format markdown`
- output did not include `postgres://` or `password`

Data refresh dry-run local Markdown:

- command: `npm.cmd --silent run cli -- data refresh --dry-run --persist-postgres --local --format markdown`
- exit code: 0
- output included `# Ingestion Dry Run`
- output included `- persist requested: yes`
- output included `- persist target: local`
- output included one `## Action Items` section
- output included one `## Next Commands` section
- output included `## Postgres Persist`
- output included `POT_LOCAL_DATABASE_URL is not configured.`
- output included `npm run cli -- data refresh --persist-postgres --local --format markdown`
- output did not include `postgres://` or `password`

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

This checkpoint only changes CLI reporting and tests. It does not change runtime UI, routes, components, CSS, or browser behavior.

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

- This checkpoint improves dry-run persistence guidance, but does not configure `DATABASE_URL` or `POT_LOCAL_DATABASE_URL`.
- Docker is still not installed or not on `PATH` in this environment, so local compose validation and local Postgres startup remain externally blocked here.
- The local-only verifier still cannot pass until `POT_LOCAL_DATABASE_URL` is configured and the local warehouse is migrated.
- Full production verification was not run because Vercel and production checks are deferred.

## Next Checkpoint

Continue local Phase 1 hardening that does not require Docker, credentials, production deployment, or Vercel access. When Docker and local database credentials are available, run local preflight, migrate the local warehouse, persist a local refresh or backfill, and rerun `phase verify --local-only --refresh-cache --include-unit-tests`.

## Commit Hash

`e9fd64ecf86655ffc4af667985d2adb69fdbb65d`

## Git Tag

`phase-1-data-refresh-dry-run-persist-guidance`
