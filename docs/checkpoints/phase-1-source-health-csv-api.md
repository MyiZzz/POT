# Checkpoint: phase-1-source-health-csv-api

## Phase

Phase 1: source health and ingestion readiness reporting.

## Objective

Expose source health as a CSV API report so operators can export cached or live source status rows without parsing JSON or Markdown tables.

## Completed Work

- Added `format=csv` support to `/api/sources`.
- Preserved the default `/api/sources` JSON response.
- Preserved `format=markdown` and `live=1` behavior while allowing `live=1&format=csv`.
- Added a reusable `sourceHealthCsv()` formatter.
- Extended production smoke to verify `/api/sources?format=csv`.
- Updated README and deployment docs for source health CSV coverage.

## Changed Files

- `README.md`
- `docs/checkpoints/phase-1-source-health-csv-api.md`
- `docs/deployment.md`
- `src/app/api/sources/route.ts`
- `src/lib/ingestion/productionSmoke.ts`
- `src/lib/reports/csv.ts`
- `tests/unit/productionSmoke.test.ts`
- `tests/unit/sourcesApi.test.ts`

## Database Migrations

None.

This checkpoint only changes a read-only API report surface and deployment verification coverage.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/sourcesApi.test.ts tests/unit/productionSmoke.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
```

## Verification Result

- Targeted source API and production smoke tests passed: 2 files, 10 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 19 files, 195 tests.
- Production build passed and generated `/api/sources`.

## Data Verification

- `/api/sources?format=csv` returns `text/csv` and includes the `source_id` export header.
- `/api/sources?live=1&format=csv` returns live source validation rows as CSV.
- Production smoke unit coverage now verifies `/api/sources?format=csv`.

## Strategy Test Result

Not a strategy-ranking change. Existing strategy tests must pass as part of the full suite.

## UI / Browser Verification

No browser UI changed. `npm.cmd --silent run build` verifies the app and API route graph compiles.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- Cached source health still reflects the active market cache unless `live=1` is requested.
- Phase 1 remains blocked on `DATABASE_URL`, remote sync, and local sync.

## Next Checkpoint

Deploy this source CSV report update, then verify production `/api/sources?format=csv`, production smoke, and Phase verifier.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-source-health-csv-api-prod`
