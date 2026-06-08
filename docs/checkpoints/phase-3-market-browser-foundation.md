# Checkpoint: phase-3-market-browser-foundation

## Phase

Phase 3: Market browser and historical charts.

## Objective

Add a usable first-pass market browser backed by the current market cache so POT can inspect assets beyond the strategy top list.

## Completed Work

- Added `/market` page with category filter, search, and Exalted/Divine/Chaos unit selector.
- Added `/market/[assetId]` asset detail page with price history, source comparison, confidence, and related strategies.
- Added `GET /api/market` and `GET /api/market/[assetId]`.
- Added `src/lib/market/browser.ts` for asset summaries, categories, filtering, unit conversion, source comparison, and related-strategy lookup.
- Added `MarketTable` component and reused the existing dense table/panel UI.
- Updated navigation to include Market.
- Updated `PriceChart` with a configurable accessibility label.
- Added tests for asset summarization, filtering, detail lookup, unit parsing, and price conversion.
- Updated README and architecture docs.

## Changed Files

- `README.md`
- `docs/architecture.md`
- `src/app/api/market/route.ts`
- `src/app/api/market/[assetId]/route.ts`
- `src/app/market/page.tsx`
- `src/app/market/[assetId]/page.tsx`
- `src/app/globals.css`
- `src/components/AppChrome.tsx`
- `src/components/MarketTable.tsx`
- `src/components/PriceChart.tsx`
- `src/lib/market/browser.ts`
- `tests/unit/marketBrowser.test.ts`

## Database Migrations

None.

## Commands Run

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Verification Result

- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm test`: passed, 6 files and 23 tests.
- `npm run build`: passed and generated `/market`, `/market/[assetId]`, `/api/market`, and `/api/market/[assetId]`.

## Strategy Test Result

Existing strategy tests passed. Market detail related-strategy lookup is covered by `tests/unit/marketBrowser.test.ts`.

## UI / Browser Verification

`npm run build` passed for all market routes. Production smoke test should be run after deployment.

## Known Risks

- Market browser uses latest cache/fixture data, not historical Postgres queries yet.
- Asset icons are not shown until icon URLs are persisted from full ingestion.
- Daily OHLC charts are not implemented yet; current chart uses available hourly/source history points.
- Search/filtering is server-rendered query-param based, not a rich client-side explorer.
- Cloud Postgres remains unverified until `DATABASE_URL` is configured.

## Next Checkpoint

Add `/sources` and `/quant` pages or move market history onto Postgres-backed data once `DATABASE_URL` is available.

## Commit Hash

Implementation commit: `24238ff60d059ae8764152c13383da18c5b4b3cf`

## Git Tag

`phase-3-market-browser-foundation`
