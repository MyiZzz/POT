# Phase 1 Checkpoint: Database Status Recovery Guidance

## Phase

Phase 1 - Postgres Data Foundation

## Objective

Make `db status` a useful recovery step for local and remote warehouse setup by adding safe action items and next commands to JSON and Markdown output.

## Completed Work

- Added CLI-level database status action items for unconfigured, unreachable, pending-migration, incomplete-schema, and ready states.
- Added next command suggestions to `db status` JSON output.
- Added `## Action Items` and `## Next Commands` sections to `db status` Markdown output.
- Reused the enriched database status report when `data audit` embeds remote and local warehouse status blocks.
- Added CLI tests for remote Markdown guidance and local JSON recovery commands.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-1-db-status-recovery-guidance.md`

## Database Migrations

None.

This checkpoint changes local CLI reporting only. It does not alter migration SQL, apply migrations, start Docker, write Postgres rows, or call Vercel.

## Commands Run

```bash
npm.cmd --silent run cli -- db status --local --format markdown
npm.cmd --silent run cli -- db status --local --format json
npm.cmd --silent test -- tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd --silent run cli -- data audit --remote --local --format markdown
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
  - 28 tests
- TypeScript passed:
  - `next typegen`
  - `tsc --noEmit`
- Lint passed:
  - `eslint . --max-warnings=0`
- Full unit suite passed:
  - 30 files
  - 309 tests
- Production build passed:
  - Next.js compiled successfully
  - route generation completed
- `git diff --check` passed with only Git line-ending warnings for touched text files.

Database status Markdown:

- command: `npm.cmd --silent run cli -- db status --local --format markdown`
- exit code: 0
- output included `## Action Items`
- output included `Set POT_LOCAL_DATABASE_URL for the local warehouse.`
- output included `## Next Commands`
- output included `npm run cli -- db preflight --local`
- output included `npm run cli -- data audit --local --format markdown`
- output did not include `postgres://` or `password`

Database status JSON:

- command: `npm.cmd --silent run cli -- db status --local --format json`
- exit code: 0
- `target`: `local`
- `envVar`: `POT_LOCAL_DATABASE_URL`
- `configured`: false
- `connected`: false
- output included action items and commands
- output did not include `postgres://` or `password`

Data audit embedded status:

- command: `npm.cmd --silent run cli -- data audit --remote --local --format markdown`
- exit code: 0
- output included enriched remote and local database status blocks
- output included remote and local action items and next commands
- output did not include database connection strings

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

- This checkpoint improves database status recovery guidance, but does not configure `DATABASE_URL` or `POT_LOCAL_DATABASE_URL`.
- Docker is still not installed or not on `PATH` in this environment, so local compose validation and local Postgres startup remain externally blocked here.
- The local-only verifier still cannot pass until `POT_LOCAL_DATABASE_URL` is configured and the local warehouse is migrated.
- Full verification still cannot pass until `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and a refresh secret are configured.

## Next Checkpoint

Continue local Phase 1 hardening that does not require Docker or credentials. When Docker is available, run `npm run db:local:config`, start local Postgres with `npm run db:local:up`, configure `POT_LOCAL_DATABASE_URL`, apply local migrations, persist a local refresh/backfill, and rerun `phase verify --local-only --refresh-cache --include-unit-tests`. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`284832353b4789444a90598ddb95333092b66173`

## Git Tag

`phase-1-db-status-recovery-guidance`
