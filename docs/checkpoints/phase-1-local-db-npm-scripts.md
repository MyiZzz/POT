# Phase 1 Checkpoint: Local Database NPM Scripts

## Phase

Phase 1 - Postgres Data Foundation

## Objective

Wrap the local Postgres compose workflow in project-level npm scripts so local database setup can be run through consistent commands before reconnecting Vercel later.

## Completed Work

- Added local database scripts:
  - `npm run db:local:up`
  - `npm run db:local:down`
  - `npm run db:local:ps`
  - `npm run db:local:config`
- Updated `db preflight --local` to recommend `npm run db:local:up` instead of the raw compose command.
- Updated README quick start and local research replica docs to use the npm script.
- Updated deployment docs to describe the npm script wrappers around `docker-compose.local.yml`.
- Added tests that pin the script definitions and preflight output.

## Changed Files

- `package.json`
- `README.md`
- `docs/deployment.md`
- `src/cli/index.ts`
- `tests/unit/cli.test.ts`
- `tests/unit/vercelConfig.test.ts`
- `docs/checkpoints/phase-1-local-db-npm-scripts.md`

## Database Migrations

None.

This checkpoint only adds npm script wrappers and updates local setup documentation. It does not apply migrations, refresh market data into Postgres, write Postgres rows, or call Vercel.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/cli.test.ts tests/unit/vercelConfig.test.ts
npm.cmd --silent run cli -- db preflight --local --format json
npm.cmd run typecheck
npm.cmd run lint
npm.cmd --silent test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --refresh-cache --include-unit-tests --format json
npm.cmd --silent run cli -- phase verify --refresh-cache --include-unit-tests --format json
git diff --check
```

## Verification Result

- Focused CLI/config tests passed:
  - 2 files
  - 25 tests
- TypeScript passed:
  - `next typegen`
  - `tsc --noEmit`
- Lint passed:
  - `eslint . --max-warnings=0`
- Full unit suite passed:
  - 30 files
  - 296 tests
- Production build passed:
  - Next.js compiled successfully
  - route generation completed
- `git diff --check` passed with only Git line-ending warnings for touched text files.

Preflight verification:

- `db preflight --local --format json` reported:
  - target: `local`
  - status: `not_configured`
  - configured: `false`
  - includes `npm run db:local:up`: yes
  - final command: `npm run cli -- phase verify --local-only --refresh-cache --include-unit-tests`

Verifier status after this checkpoint:

- Local-only verifier:
  - scope: `local`
  - ok: `false`
  - passed: 15
  - warnings: 0
  - blocked: 1
  - audit targets: `local`
  - cache status: `fresh`
  - remaining blocker: `local_sync_audit`
- Full verifier:
  - scope: `full`
  - ok: `false`
  - passed: 16
  - warnings: 0
  - blocked: 3
  - audit targets: `remote,local`
  - cache status: `fresh`
  - includes local sync audit: yes
  - includes remote sync audit: yes
  - includes cron readiness: yes

One local-only verifier run briefly reported `blocked: 2`; the immediate follow-up non-pass check showed only `local_sync_audit`, and a final local-only verifier summary returned to `passed: 15`, `warnings: 0`, `blocked: 1`.

## UI / Browser Verification

Not run.

This checkpoint only changes npm scripts, CLI preflight output, and documentation. It does not change runtime UI, routes, components, CSS, or browser behavior.

## Data Verification

- No Postgres write was attempted.
- No migration was applied.
- No local Postgres container was started.
- No production deployment was attempted.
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

- Docker is not installed or not on `PATH` in this environment, so `npm run db:local:config`, `npm run db:local:up`, and container startup remain unverified here.
- The local-only verifier still cannot pass until `POT_LOCAL_DATABASE_URL` is configured and the local warehouse is migrated.
- Full verification still cannot pass until `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and a refresh secret are configured.

## Next Checkpoint

When Docker is available, run `npm run db:local:config`, `npm run db:local:up`, set `POT_LOCAL_DATABASE_URL`, apply local migrations, persist a local refresh, and rerun `phase verify --local-only --refresh-cache --include-unit-tests`. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`917b40d0c81998070aae8eddeb28cc3c06ffea46`

## Git Tag

`phase-1-local-db-npm-scripts`
