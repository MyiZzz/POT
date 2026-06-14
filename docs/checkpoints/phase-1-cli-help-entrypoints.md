# Phase 1 Checkpoint: CLI Help Entrypoints

## Phase

Phase 1 - Postgres Data Foundation

## Objective

Make the local CLI easier to operate by turning explicit help requests into successful, scoped usage output for top-level and command-group workflows.

## Completed Work

- Extracted CLI usage text into reusable command and footer lists.
- Added explicit `help`, `--help`, and `-h` handling before command dispatch.
- Added group-specific help output for workflows such as `data --help` and `sync pull --help`.
- Kept unknown commands as failures while reusing the same canonical usage text.
- Added CLI tests for top-level help, group help, and sync workflow help.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-1-cli-help-entrypoints.md`

## Database Migrations

None.

This checkpoint changes CLI command discovery only. It does not alter migrations, apply migrations, start Docker, write Postgres rows, or call Vercel.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/cli.test.ts
npm.cmd --silent run cli -- --help
npm.cmd --silent run cli -- data --help
npm.cmd --silent run cli -- sync pull --help
git diff --check
npm.cmd run typecheck
npm.cmd run lint
npm.cmd --silent test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --refresh-cache --include-unit-tests --format json
npm.cmd --silent run cli -- phase verify --refresh-cache --include-unit-tests --format json
```

## Verification Result

- Focused CLI tests passed:
  - 1 file
  - 24 tests
- Top-level help command passed:
  - command: `npm.cmd --silent run cli -- --help`
  - exit code: 0
  - output included `Usage:`
  - output included `data backfill`
  - output included `sync pull`
  - output did not include `Unknown command.`
- Data group help command passed:
  - command: `npm.cmd --silent run cli -- data --help`
  - exit code: 0
  - output included `Usage for data:`
  - output included `data refresh`, `data backfill`, and `data audit`
  - output excluded deployment commands
- Sync help command passed:
  - command: `npm.cmd --silent run cli -- sync pull --help`
  - exit code: 0
  - output included `Usage for sync:`
  - output included `sync status` and `sync pull`
  - output excluded data refresh commands
- TypeScript passed:
  - `next typegen`
  - `tsc --noEmit`
- Lint passed:
  - `eslint . --max-warnings=0`
- Full unit suite passed:
  - 30 files
  - 305 tests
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
- remaining warning: `local_runtime_readiness`
- remaining blocker: `local_sync_audit`

Full verifier:

- command: `npm.cmd --silent run cli -- phase verify --refresh-cache --include-unit-tests --format json`
- scope: `full`
- passed: 17
- warnings: 1
- blocked: 3
- remaining warning: `local_runtime_readiness`
- remaining blockers:
  - `remote_sync_audit`
  - `local_sync_audit`
  - `cron_readiness`

## UI / Browser Verification

Not run.

This checkpoint only changes CLI command discovery and tests. It does not change runtime UI, routes, components, CSS, or browser behavior.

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

- This checkpoint improves CLI discoverability but does not resolve missing database credentials or local Docker availability.
- Docker is still not installed or not on `PATH` in this environment, so local compose validation and local Postgres startup remain externally blocked here.
- The local-only verifier still cannot pass until `POT_LOCAL_DATABASE_URL` is configured and the local warehouse is migrated.
- Full verification still cannot pass until `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and a refresh secret are configured.

## Next Checkpoint

Continue local Phase 1 hardening that does not require Docker or credentials. When Docker is available, run `npm run db:local:config`, start local Postgres with `npm run db:local:up`, configure `POT_LOCAL_DATABASE_URL`, apply local migrations, persist a local refresh, and rerun `phase verify --local-only --refresh-cache --include-unit-tests`. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`534a2f79fa933e9078374d5ee4e1484ef5517ee2`

## Git Tag

`phase-1-cli-help-entrypoints`
