# Phase 1 Checkpoint: Data Audit JSON Recovery Guidance

## Phase

Phase 1 - Postgres Data Foundation

## Objective

Make `data audit` and `sync status` JSON output match the recovery guidance already available in Markdown by enriching embedded database status blocks with action items and next commands.

## Completed Work

- Added a CLI-layer data audit JSON wrapper that preserves the underlying audit result while enriching database status blocks.
- Added `actionItems` and `commands` to top-level `database` JSON output for single-target audit/sync status results.
- Added `actionItems` and `commands` to `databaseTargets.remote.database` and `databaseTargets.local.database` JSON output.
- Reused the existing database status recovery guidance instead of duplicating command rules.
- Added CLI tests for dual-target `data audit` JSON and local `sync status` JSON.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-1-data-audit-json-recovery-guidance.md`

## Database Migrations

None.

This checkpoint changes local CLI JSON reporting only. It does not alter migration SQL, apply migrations, start Docker, write Postgres rows, or call Vercel.

## Commands Run

```bash
npm.cmd --silent run cli -- data audit --remote --local --format json
npm.cmd --silent run cli -- sync status --local --format json
npm.cmd --silent test -- tests/unit/cli.test.ts
npm.cmd run typecheck
git diff --check
npm.cmd run lint
npm.cmd --silent test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --refresh-cache --include-unit-tests --format json
npm.cmd --silent run cli -- phase verify --refresh-cache --include-unit-tests --format json
```

## Verification Result

- Focused CLI tests passed:
  - 1 file
  - 30 tests
- TypeScript passed:
  - `next typegen`
  - `tsc --noEmit`
- Lint passed:
  - `eslint . --max-warnings=0`
- Full unit suite passed:
  - 30 files
  - 311 tests
- Production build passed:
  - Next.js compiled successfully
  - route generation completed
- `git diff --check` passed with only Git line-ending warnings for touched text files.

Data audit JSON:

- command: `npm.cmd --silent run cli -- data audit --remote --local --format json`
- exit code: 0
- `databaseTargets.remote.database.actionItems` included `Set DATABASE_URL for the remote warehouse.`
- `databaseTargets.remote.database.commands` included `npm run cli -- db preflight`
- `databaseTargets.local.database.actionItems` included `Set POT_LOCAL_DATABASE_URL for the local warehouse.`
- `databaseTargets.local.database.commands` included `npm run cli -- db preflight --local`
- output did not include `postgres://` or `password`

Sync status JSON:

- command: `npm.cmd --silent run cli -- sync status --local --format json`
- exit code: 0
- top-level `database.actionItems` included `Set POT_LOCAL_DATABASE_URL for the local warehouse.`
- top-level `database.commands` included `npm run cli -- data audit --local --format markdown`
- output did not include `postgres://` or `password`

Local-only verifier:

- command: `npm.cmd --silent run cli -- phase verify --local-only --refresh-cache --include-unit-tests --format json`
- first run showed a transient `source_validation` warning
- rerun scope: `local`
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

- This checkpoint improves JSON recovery guidance, but does not configure `DATABASE_URL` or `POT_LOCAL_DATABASE_URL`.
- Docker is still not installed or not on `PATH` in this environment, so local compose validation and local Postgres startup remain externally blocked here.
- The local-only verifier still cannot pass until `POT_LOCAL_DATABASE_URL` is configured and the local warehouse is migrated.
- Full verification still cannot pass until `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and a refresh secret are configured.

## Next Checkpoint

Continue local Phase 1 hardening that does not require Docker or credentials. When Docker is available, run `npm run db:local:config`, start local Postgres with `npm run db:local:up`, configure `POT_LOCAL_DATABASE_URL`, apply local migrations, persist a local refresh/backfill, and rerun `phase verify --local-only --refresh-cache --include-unit-tests`. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`d521e8514b3fccd94d44615e52af29987c05ce34`

## Git Tag

`phase-1-data-audit-json-recovery-guidance`
