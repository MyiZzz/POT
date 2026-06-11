# Checkpoint: phase-1-source-health-api-markdown

## Phase

Phase 1: source health and ingestion readiness reporting.

## Objective

Expose source health as a portable Markdown API report and make production smoke verify the source health report surface.

## Completed Work

- Added `format=markdown` / `format=md` support to `/api/sources`.
- Preserved the default `/api/sources` JSON response.
- Preserved `live=1` behavior while allowing `live=1&format=markdown` for live source validation reports.
- Reused the existing `sourceHealthMarkdown()` formatter for API output.
- Added production smoke coverage for `/api/sources?format=markdown`.
- Updated README and deployment docs to document the Markdown source-health export.

## Changed Files

- `README.md`
- `docs/checkpoints/phase-1-source-health-api-markdown.md`
- `docs/deployment.md`
- `src/app/api/sources/route.ts`
- `src/lib/ingestion/productionSmoke.ts`
- `tests/unit/productionSmoke.test.ts`
- `tests/unit/sourcesApi.test.ts`

## Database Migrations

None.

This checkpoint only changes a read-only API report surface and deployment verification coverage.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/sourcesApi.test.ts tests/unit/productionSmoke.test.ts tests/unit/sources.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
```

## Verification Result

- Targeted source API, production smoke, and source adapter tests passed: 3 files, 25 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 19 files, 185 tests.
- Production build passed and generated `/api/sources`.

## Data Verification

- This checkpoint does not write cache files or Postgres rows.
- Cached source health remains the default source for `/api/sources`.
- `live=1` remains available for active source validation.

## Strategy Test Result

Not a strategy-ranking change. Existing strategy tests passed as part of the full suite.

## UI / Browser Verification

No browser UI changed. `npm.cmd --silent run build` verified the app and API route graph compiles.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- Source health reflects cached state unless `live=1` is requested.
- Phase 1 remains blocked on `DATABASE_URL`, remote sync, and local sync.

## Next Checkpoint

Deploy this source report update, then verify production `/api/sources?format=markdown`, production smoke, and Phase verifier.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-source-health-api-markdown-prod`
