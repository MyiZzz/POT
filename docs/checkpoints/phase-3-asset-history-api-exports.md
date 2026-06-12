# Checkpoint: phase-3-asset-history-api-exports

## Phase

Phase 3: Market Browser And Historical Charts

## Objective

Expose per-asset price and volume history through a dedicated API surface so market research tools can fetch hourly history, daily OHLC bars, and volume points without parsing the full asset research payload.

## Completed Work

- Added `GET /api/market/[assetId]/history` with JSON as the default response.
- Added `format=markdown` / `format=md` support for per-asset history reports.
- Added `format=csv` support for per-asset history exports.
- Reused existing asset research aggregation for hourly history, daily OHLC, and volume history.
- Extended production smoke to verify dynamic asset history JSON, Markdown, and CSV endpoints from a live `/api/market` asset key.
- Updated README and deployment docs for the dedicated asset history API.

## Changed Files

- `README.md`
- `docs/checkpoints/phase-3-asset-history-api-exports.md`
- `docs/deployment.md`
- `src/app/api/market/[assetId]/history/route.ts`
- `src/lib/ingestion/productionSmoke.ts`
- `src/lib/reports/csv.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/marketApi.test.ts`
- `tests/unit/productionSmoke.test.ts`

## Database Migrations

None.

This checkpoint exposes cache-backed history already present in the market state. It does not change warehouse schema or persistence behavior.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/marketApi.test.ts tests/unit/productionSmoke.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
```

## Verification Result

- Targeted market API and production smoke tests passed: 2 files, 17 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 19 files, 193 tests.
- Production build passed and generated `/api/market/[assetId]/history`.

## Market API Test Result

- `/api/market/[assetId]/history` returns JSON with asset identity, hourly history, daily OHLC bars, and volume points.
- `/api/market/[assetId]/history?format=markdown` returns `text/markdown` and includes `# Asset History:`.
- `/api/market/[assetId]/history?format=csv` returns `text/csv` and includes the `row_type` export column.
- Production smoke unit coverage now verifies dynamic asset history JSON, Markdown, and CSV endpoints.

## UI / Browser Verification

No browser UI changed. `npm.cmd --silent run build` verifies the app and API route graph compiles.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- Asset history remains cache-backed until `DATABASE_URL` and warehouse sync are configured.
- Phase 1 remains blocked on `DATABASE_URL`, remote sync, and local sync.
- Dynamic production smoke history probes depend on `/api/market` returning at least one current asset.

## Next Checkpoint

Deploy this API history update, then verify production per-asset history JSON, Markdown, and CSV exports through smoke and Phase verifier.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-3-asset-history-api-exports-prod`
