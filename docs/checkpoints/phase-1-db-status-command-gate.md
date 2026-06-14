# Phase 1 Checkpoint: DB Status Command Gate

Date: 2026-06-14

## Objective

Keep `db status` next-command guidance read-safe when the target warehouse is not configured.

## Changes

- Removed direct `data refresh --persist-postgres ...` retry commands from `db status` reports when the database URL is missing.
- Kept safe inspection commands in not-configured status output:
  - local runtime helper commands for the local target,
  - `npm run cli -- db preflight`,
  - `npm run cli -- db migrate --dry-run`,
  - `npm run cli -- data audit --remote --format markdown`,
  - `npm run cli -- data audit --local --format markdown`.
- Updated CLI tests to prove remote and local not-configured status reports do not surface write-oriented refresh retry commands before configuration is fixed.
- Updated dual-target data audit recovery assertions to keep both database target command lists read-safe while URLs are missing.

## Files Changed

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-1-db-status-command-gate.md`

## Database Migrations

None.

## Verification

Focused checks:

- `npm.cmd --silent test -- tests/unit/cli.test.ts`
  - Passed: 1 file, 41 tests.
- `npm.cmd --silent run cli -- db status --local --format json`
  - Confirmed `configured=false`.
  - Confirmed `connected=false`.
  - Confirmed commands include local runtime helper commands.
  - Confirmed commands include `npm run cli -- db preflight --local`.
  - Confirmed commands include `npm run cli -- db migrate --dry-run --local`.
  - Confirmed commands include `npm run cli -- data audit --local --format markdown`.
  - Confirmed commands do not include `npm run cli -- data refresh --persist-postgres --local --format markdown`.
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

- Code commit: `408d2213882949714dfcdfb9dd2806c91e3daf63`
- Tag: `phase-1-db-status-command-gate`
