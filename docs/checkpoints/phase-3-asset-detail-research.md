# Checkpoint: phase-3-asset-detail-research

## Phase

Phase 3: Market browser and historical charting.

## Objective

Enrich asset detail pages so each market asset exposes price, volume, source comparison, quant signals, related strategies, and raw source references from the same current market state.

## Completed Work

- Added `buildAssetResearch()` as the shared aggregation entrypoint for asset details.
- Added single-asset quant signal generation so detail pages are not limited by the global `/quant` Top-N report.
- Updated `GET /api/market/:assetId` to return quant signals, volume history, and raw source refs alongside existing source comparison and related strategies.
- Updated `/market/[assetId]` with hourly price chart, volume proxy chart, source comparison, quant signal table, related strategy table, and raw source refs table.
- Updated README and architecture docs to document the enriched asset detail surface.
- Added unit coverage for asset research aggregation.

## Changed Files

- `README.md`
- `docs/architecture.md`
- `src/app/api/market/[assetId]/route.ts`
- `src/app/market/[assetId]/page.tsx`
- `src/lib/market/assetResearch.ts`
- `src/lib/quant/signals.ts`
- `tests/unit/marketBrowser.test.ts`

## Database Migrations

None.

## Commands Run

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run cli -- data audit --format json
npm run cli -- sources validate --format json
git diff --check
```

Also ran a changed-file sensitive-word scan. No actual credential values were found.

## Verification Result

- `npm run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm run lint`: passed.
- `npm test`: passed, 7 files and 32 tests.
- `npm run build`: passed and generated `/market/[assetId]` plus the existing app/API routes.
- `data audit --format json`: passed with 546 assets, 385 market snapshots, 1400 exchange pairs, 14 raw samples, and 3 cached source health rows.
- `sources validate --format json`: passed; POE2Scout and poe2db returned ok, poe.ninja remained degraded with HTTP 400 validation errors, reference-only sources remained degraded/disabled as expected.
- `git diff --check`: passed.

## Strategy Test Result

Existing strategy, market, quant, and backtest tests passed as part of the full suite. This checkpoint does not change strategy ranking.

## UI / Browser Verification

`npm run build` passed for the enriched asset detail route. Production smoke verification should be run after deployment.

## Known Risks

- Raw source refs are source-level cached samples for the asset's source set; the current source layer does not store per-asset raw JSON excerpts for every asset.
- Volume history uses available quantity/supply proxies from source snapshots until Postgres daily/hourly history is configured.
- Cloud Postgres remains unverified because `DATABASE_URL` is not configured.
- Live poe.ninja validation is still degraded; the app continues with POE2Scout primary data and local cache fallback.

## Next Checkpoint

Continue Phase 3 by adding asset icons/daily OHLC when source metadata is available, or return to Phase 1 Cloud Postgres setup once `DATABASE_URL` is available.

## Commit Hash

Implementation commit: `00b0efbb4a0ac3ad1e93677f3f5dfbd2bd4b9f73`

## Git Tag

`phase-3-asset-detail-research`
