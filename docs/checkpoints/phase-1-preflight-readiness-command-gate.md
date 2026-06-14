# Phase 1 Checkpoint: Preflight Readiness Command Gate

Date: 2026-06-14

## Objective

Keep `db preflight` next-command guidance aligned with the current database readiness state, so unconfigured or unreachable warehouses do not surface write-oriented follow-up commands.

## Changes

- Split database preflight commands into:
  - local runtime commands,
  - safe inspection commands,
  - write commands that appear only after the target is configured and reachable.
- `db preflight --local` in `not_configured` state now keeps safe inspection commands:
  - `npm run cli -- db status --local`
  - `npm run cli -- db migrate --dry-run --local`
  - `npm run cli -- data audit --local`
  - `npm run cli -- phase verify --local-only --refresh-cache --include-unit-tests`
- `db preflight --local` no longer suggests `npm run cli -- db migrate --local` or `npm run cli -- data refresh --persist-postgres --local` while the local warehouse is not configured.
- Updated CLI tests to prove the local not-configured preflight output excludes write-oriented commands and keeps safe inspection commands.

## Files Changed

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-1-preflight-readiness-command-gate.md`

## Database Migrations

None.

## Verification

Focused checks:

- `npm.cmd --silent test -- tests/unit/cli.test.ts`
  - Passed: 1 file, 41 tests.
- `npm.cmd --silent run cli -- db preflight --local --format json`
  - Confirmed `target=local`.
  - Confirmed `status=not_configured`.
  - Confirmed commands include `npm run cli -- db migrate --dry-run --local`.
  - Confirmed commands include `npm run cli -- data audit --local`.
  - Confirmed commands do not include `npm run cli -- db migrate --local`.
  - Confirmed commands do not include `npm run cli -- data refresh --persist-postgres --local`.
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

- Code commit: `9b9b348807707ff6f2da5181e07b687fa35b70d9`
- Tag: `phase-1-preflight-readiness-command-gate`
