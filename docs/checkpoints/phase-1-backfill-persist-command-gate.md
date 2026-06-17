# Phase 1 Checkpoint: Backfill Persist Command Gate

Date: 2026-06-18

## Objective

Keep `data backfill --persist-postgres` recovery guidance read-safe when the selected warehouse is not configured.

## Changes

- Updated skipped backfill persistence reports so top-level next commands no longer suggest rerunning `data backfill ... --persist-postgres` while the database URL is missing.
- Kept safe recovery commands in skipped backfill output:
  - `npm run cli -- data backfill --from ... --to ... --format markdown`,
  - `npm run cli -- db preflight`,
  - `npm run cli -- db migrate --dry-run`,
  - `npm run cli -- data audit --remote --format markdown`.
- Reused the existing skipped persistence command helper so backfill recovery is aligned with skipped refresh, scan, and backtest persistence reports.
- Added a CLI regression test proving skipped backfill persistence excludes `--persist-postgres` from both top-level and nested recovery command lists.

## Files Changed

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-1-backfill-persist-command-gate.md`

## Database Migrations

None.

## Verification

Focused checks:

- `npm.cmd --silent test -- tests/unit/cli.test.ts`
  - Passed: 1 file, 42 tests.
- `npm.cmd --silent run cli -- data backfill --from 2026-06-13 --to 2026-06-14 --max-hours 25 --persist-postgres --format json`
  - Confirmed `persistRequested=true`.
  - Confirmed `postgresWritten=false`.
  - Confirmed skipped persistence output.
  - Confirmed top-level commands include the safe backfill preview command.
  - Confirmed top-level commands include `npm run cli -- db preflight`.
  - Confirmed top-level commands include `npm run cli -- db migrate --dry-run`.
  - Confirmed top-level commands include `npm run cli -- data audit --remote --format markdown`.
  - Confirmed top-level commands do not include `--persist-postgres`.
  - Confirmed nested persist commands do not include `--persist-postgres`.

Baseline checks:

- `git diff --check`
  - Passed. Windows CRLF conversion warnings only.
- `npm.cmd run typecheck`
  - Passed.
- `npm.cmd run lint`
  - Passed.
- `npm.cmd --silent test`
  - Passed: 31 files, 328 tests.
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

- Code commit: `5fa79e1c1fc9c45b828691d4c6f1a13e844e3261`
- Tag: `phase-1-backfill-persist-command-gate`
