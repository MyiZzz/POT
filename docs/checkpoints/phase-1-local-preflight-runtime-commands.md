# Phase 1 Checkpoint: Local Preflight Runtime Commands

Date: 2026-06-14

## Objective

Make `db preflight --local` expose the same local Docker/Postgres runtime command chain that the rest of the local warehouse recovery flow already recommends.

## Changes

- Local database preflight JSON now includes `npm run db:local:ps` in the next-command list.
- Local database preflight Markdown now shows every local runtime helper command:
  - `npm run db:local:config`
  - `npm run db:local:up`
  - `npm run db:local:ps`
  - `npm run db:local:down`
- Updated CLI tests to prove the local preflight Markdown and JSON reports include the expanded command evidence.

## Files Changed

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-1-local-preflight-runtime-commands.md`

## Database Migrations

None.

## Verification

Focused checks:

- `npm.cmd --silent test -- tests/unit/cli.test.ts`
  - Passed: 1 file, 41 tests.
- `npm.cmd --silent run cli -- db preflight --local --format json`
  - Confirmed `target=local`.
  - Confirmed `status=not_configured`.
  - Confirmed commands include `npm run db:local:config`, `npm run db:local:up`, `npm run db:local:ps`, and `npm run cli -- db status --local`.
  - Confirmed no `postgres://`, `postgresql://`, or `password` marker in output.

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

## Operational Boundaries

- Did not open or print `.env.local`.
- Did not start Docker.
- Did not run Postgres writes.
- Did not apply migrations.
- Did not push to Vercel.
- Did not push to any remote Git branch.
- Phase verifier refreshed only ignored local cache data.

## Commit

- Code commit: `f6d3f971c53de1cb7ee1710b7304b0ac18dd9e3c`
- Tag: `phase-1-local-preflight-runtime-commands`
