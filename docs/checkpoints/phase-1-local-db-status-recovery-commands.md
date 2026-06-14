# Phase 1 Checkpoint: Local DB Status Recovery Commands

Date: 2026-06-14

## Objective

Make `db status --local` recovery output directly actionable when the local warehouse is not configured or not reachable, matching the existing local-first Docker/Postgres workflow without requiring Docker or a real database during verification.

## Changes

- Local database status now tells the operator to set `POT_LOCAL_DATABASE_URL` in `.env.local` when the local warehouse is not configured.
- Local database status now includes local runtime recovery commands:
  - `npm run db:local:config`
  - `npm run db:local:up`
  - `npm run db:local:ps`
- Local disconnected status now mentions local service recovery before rerunning local preflight.
- Remote database status guidance remains unchanged.
- Added coverage for `db status --local`, `data audit --local`, and `sync status --local` JSON recovery output.

## Files Changed

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-1-local-db-status-recovery-commands.md`

## Database Migrations

None.

## Verification

Focused checks:

- `npm.cmd --silent test -- tests/unit/cli.test.ts`
  - Passed: 1 file, 41 tests.

Baseline checks:

- `git diff --check`
  - Passed. Windows CRLF conversion warnings only.
- `npm.cmd run typecheck`
  - Passed.
- `npm.cmd run lint`
  - Passed.
- `npm.cmd --silent test`
  - Passed: 31 files, 327 tests.
- `npm.cmd run build`
  - Passed.

Phase verifier:

- `npm.cmd --silent run cli -- phase verify --local-only --refresh-cache --include-unit-tests --format json`
  - Result: `ok=false`, scope `local`.
  - Passed checks: 16.
  - Warnings: 1, `local_runtime_readiness`.
  - Blocked: 1, `local_sync_audit`.
  - Remaining warning/blocker are external local Docker runtime and local warehouse configuration issues.

Spot check:

- `npm.cmd --silent run cli -- db status --local --format json`
  - Confirmed `target=local`.
  - Confirmed `configured=false` and `connected=false`.
  - Confirmed commands include `npm run db:local:config`, `npm run db:local:up`, `npm run db:local:ps`, and `npm run cli -- db preflight --local`.
  - Confirmed no `postgres://`, `postgresql://`, or `password` marker in output.

## Operational Boundaries

- Did not open or print `.env.local`.
- Did not start Docker.
- Did not run Postgres writes.
- Did not apply migrations.
- Did not push to Vercel.
- Did not push to any remote Git branch.
- Phase verifier refreshed only ignored local cache data.

## Commit

- Code commit: `325baa132597e68580b86b77d6d2b2b73674b80f`
- Tag: `phase-1-local-db-status-recovery-commands`
