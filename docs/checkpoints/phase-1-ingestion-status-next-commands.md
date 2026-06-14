# Phase 1 Checkpoint: Ingestion Status Next Commands

Date: 2026-06-14

## Objective

Expose actionable next commands from ingestion status in every supported report format so operators can move from a status report to the next local validation step without guessing the CLI sequence.

## Changes

- Added top-level `commands` to `IngestionStatus`.
- Derived commands from cache freshness, remote database status, local database status, and remote/local sync comparisons.
- Rendered the commands in Markdown under `## Next Commands`.
- Added a `commands` column to CSV output.
- Preserved JSON output by including the new top-level array directly.
- Updated ingestion status, API, and CLI unit coverage for JSON, Markdown, and CSV output.

## Files Changed

- `src/lib/ingestion/status.ts`
- `src/lib/reports/markdown.ts`
- `src/lib/reports/csv.ts`
- `tests/unit/ingestionStatus.test.ts`
- `tests/unit/ingestionApi.test.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-1-ingestion-status-next-commands.md`

## Verification

Focused checks:

- `npm.cmd --silent test -- tests/unit/ingestionStatus.test.ts tests/unit/ingestionApi.test.ts tests/unit/cli.test.ts`
  - Passed: 3 files, 47 tests.
- `npm.cmd run typecheck`
  - Passed.

Report spot checks:

- `npm.cmd --silent run cli -- ingestion status --format json`
  - Confirmed `commands` includes status, dry-run refresh, remote preflight, and local preflight commands.
  - Checked for `postgres://` and `password` markers.
- `npm.cmd --silent run cli -- ingestion status --format markdown`
  - Confirmed `## Next Commands` and key command entries.
  - Checked for `postgres://` and `password` markers.
- `npm.cmd --silent run cli -- ingestion status --format csv`
  - Confirmed `commands` header and key command entries.
  - Checked for `postgres://` and `password=` markers.

Baseline checks:

- `git diff --check`
  - Passed. Windows CRLF conversion warnings only.
- `npm.cmd run lint`
  - Passed.
- `npm.cmd --silent test`
  - Passed: 31 files, 320 tests.
- `npm.cmd run build`
  - Passed.

Phase verifier:

- `npm.cmd --silent run cli -- phase verify --local-only --refresh-cache --include-unit-tests --format json`
  - Result: `ok=false`, scope `local`.
  - Passed checks: 16.
  - Warnings: 1, `local_runtime_readiness`.
  - Blocked: 1, `local_sync_audit`.
  - Interpreted as an environment readiness blocker, not a code regression.

## Operational Boundaries

- Did not inspect `.env.local`.
- Did not start Docker.
- Did not run Postgres writes.
- Did not apply migrations.
- Did not push to Vercel.
- Did not push to any remote Git branch.
- Phase verifier refreshed only ignored local cache data.

## Commit

- Code commit: `4184db82336200d0724e054b76b63fe7002933b5`
- Tag: `phase-1-ingestion-status-next-commands`
