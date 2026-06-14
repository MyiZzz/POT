# Phase 1 Checkpoint: Ingestion CSV Smoke Coverage

Date: 2026-06-14

## Objective

Include the ingestion status CSV endpoint in production smoke coverage so the deployment verifier checks the same ingestion report surface exposed by the API and CLI.

## Changes

- Added `ingestion_csv` to the production smoke endpoint type and probe list.
- Probed `/api/ingestion?format=csv` for `text/csv` output.
- Required the CSV body to include both `cache_freshness` and `commands`.
- Updated production smoke fixtures and assertions for the new endpoint.

## Files Changed

- `src/lib/ingestion/productionSmoke.ts`
- `tests/unit/productionSmoke.test.ts`
- `docs/checkpoints/phase-1-ingestion-csv-smoke.md`

## Database Migrations

None.

## Verification

Focused checks:

- `npm.cmd --silent test -- tests/unit/productionSmoke.test.ts`
  - Passed: 1 file, 13 tests.

Baseline checks:

- `git diff --check`
  - Passed. Windows CRLF conversion warnings only.
- `npm.cmd run typecheck`
  - Passed.
- `npm.cmd run lint`
  - Passed.
- `npm.cmd --silent test`
  - Passed: 31 files, 320 tests.
- `npm.cmd run build`
  - Passed.

Phase verifier:

- `npm.cmd --silent run cli -- phase verify --local-only --refresh-cache --include-unit-tests --format json`
  - Result: `ok=false`, scope `local`.
  - Passed checks: 15.
  - Warnings: 2, `market_scope_coverage` and `local_runtime_readiness`.
  - Blocked: 1, `local_sync_audit`.
  - Interpreted as local data and runtime readiness evidence gaps, not a production smoke code regression.

## Operational Boundaries

- Did not inspect `.env.local`.
- Did not start Docker.
- Did not run Postgres writes.
- Did not apply migrations.
- Did not push to Vercel.
- Did not push to any remote Git branch.
- Phase verifier refreshed only ignored local cache data.

## Commit

- Code commit: `3c77cbc73436b3f3dceb73347a8f306eeb34e306`
- Tag: `phase-1-ingestion-csv-smoke`
