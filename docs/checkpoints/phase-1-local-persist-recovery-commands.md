# Phase 1 Checkpoint: Local Persist Recovery Commands

Date: 2026-06-14

## Objective

Make local Postgres persistence recovery more direct when `data refresh --persist-postgres --local` is requested before the local warehouse is configured.

## Changes

- Local skipped Postgres persistence reports now tell the operator to set `POT_LOCAL_DATABASE_URL` in `.env.local`.
- Local skipped Postgres persistence reports now include local Docker service recovery commands:
  - `npm run db:local:config`
  - `npm run db:local:up`
  - `npm run db:local:ps`
- Remote skipped persistence guidance remains unchanged.
- Added CLI coverage for local dry-run Markdown and JSON reports.

## Files Changed

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-1-local-persist-recovery-commands.md`

## Database Migrations

None.

## Verification

Focused checks:

- `npm.cmd --silent test -- tests/unit/cli.test.ts`
  - Passed: 1 file, 40 tests.
- `npm.cmd --silent run cli -- data refresh --dry-run --persist-postgres --local --format json`
  - Confirmed `persistTarget=local`.
  - Confirmed skipped reason is `POT_LOCAL_DATABASE_URL is not configured.`
  - Confirmed recovery commands include `npm run db:local:config`, `npm run db:local:up`, `npm run db:local:ps`, and `npm run cli -- db preflight --local`.
  - Confirmed no `postgres://`, `postgresql://`, or `password` marker in output.

Baseline checks:

- `git diff --check`
  - Passed. Windows CRLF conversion warnings only.
- `npm.cmd run typecheck`
  - Passed.
- `npm.cmd run lint`
  - Passed.
- `npm.cmd --silent test`
  - Passed: 31 files, 326 tests.
- `npm.cmd run build`
  - Passed.

Phase verifier:

- `npm.cmd --silent run cli -- phase verify --local-only --refresh-cache --include-unit-tests --format json`
  - Result: `ok=false`, scope `local`.
  - Passed checks: 16.
  - Warnings: 1, `local_runtime_readiness`.
  - Blocked: 1, `local_sync_audit`.
  - Remaining warning/blocker are external local runtime and local warehouse configuration issues.

## Operational Boundaries

- Did not open or print `.env.local`.
- Did not start Docker.
- Did not run Postgres writes.
- Did not apply migrations.
- Did not push to Vercel.
- Did not push to any remote Git branch.
- Phase verifier refreshed only ignored local cache data.

## Commit

- Code commit: `12f8fd297737bc28a2c3d1736b43164a7465b77a`
- Tag: `phase-1-local-persist-recovery-commands`
