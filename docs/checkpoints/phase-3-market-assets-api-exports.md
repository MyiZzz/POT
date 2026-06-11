# Checkpoint: phase-3-market-assets-api-exports

## Phase

Phase 3: Market Browser And Historical Charts

## Objective

Expose the market asset list as portable Markdown and CSV API reports, then make production smoke verify those report surfaces alongside the existing market JSON and per-asset detail endpoints.

## Completed Work

- Added `format=markdown` / `format=md` support to `/api/market`.
- Added `format=csv` support to `/api/market`.
- Preserved the default `/api/market` JSON response and existing `category` / `q` filters.
- Added reusable market asset Markdown and CSV formatters.
- Extended production smoke to verify `/api/market?format=markdown` and `/api/market?format=csv`.
- Updated README and deployment docs for market list API export formats and smoke coverage.

## Changed Files

- `README.md`
- `docs/checkpoints/phase-3-market-assets-api-exports.md`
- `docs/deployment.md`
- `src/app/api/market/route.ts`
- `src/lib/ingestion/productionSmoke.ts`
- `src/lib/reports/csv.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/marketApi.test.ts`
- `tests/unit/productionSmoke.test.ts`

## Database Migrations

None.

This checkpoint only adds cache-backed API export surfaces and deployment verification coverage.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/marketApi.test.ts tests/unit/productionSmoke.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
```

## Verification Result

- Targeted market API and production smoke tests passed: 2 files, 12 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 19 files, 188 tests.
- Production build passed and generated `/api/market` plus `/api/market/[assetId]`.

## Market API Test Result

- `/api/market` preserves the default JSON response and includes current assets/categories.
- `/api/market?format=markdown&q=storm` returns `text/markdown` and includes `# Market Assets`.
- `/api/market?format=csv&q=storm` returns `text/csv` and includes the `asset_key` export header.
- Production smoke unit coverage now verifies `/api/market?format=markdown` and `/api/market?format=csv`.

## UI / Browser Verification

No browser UI changed. `npm.cmd --silent run build` verifies the app and API route graph compiles.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- Market reports remain cache-backed until `DATABASE_URL` and warehouse sync are configured.
- Phase 1 remains blocked on `DATABASE_URL`, remote sync, and local sync.
- The production smoke detail probe still depends on `/api/market` returning at least one current asset.

## Next Checkpoint

Deploy this API report update, then verify production `/api/market` exports, dynamic per-asset exports, production smoke, and Phase verifier.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-3-market-assets-api-exports-prod`
