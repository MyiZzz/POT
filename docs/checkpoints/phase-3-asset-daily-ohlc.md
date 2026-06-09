# Checkpoint: phase-3-asset-daily-ohlc

## Phase

Phase 3: Market browser and historical charting.

## Objective

Add daily OHLC and volume history to asset detail research so the market browser can show more than hourly point history for each asset.

## Completed Work

- Added a daily OHLC aggregation helper for asset history.
- Extended the `AssetResearch` API payload with `dailyOhlcHistory`.
- Added an asset detail daily close chart and daily OHLC/volume table.
- Updated market browser README coverage to mention daily OHLC and volume history.
- Added unit coverage for OHLC aggregation and asset research payload shape.

## Changed Files

- `README.md`
- `src/app/market/[assetId]/page.tsx`
- `src/lib/market/assetResearch.ts`
- `tests/unit/marketBrowser.test.ts`

## Database Migrations

None.

This checkpoint derives daily OHLC bars from the current cache-backed asset history. It does not change warehouse schema or persistence behavior.

## Commands Run

```bash
npm.cmd test -- tests/unit/marketBrowser.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run cli -- data audit --remote --format json
npm.cmd run cli -- sources validate --format json
npm.cmd run cli -- quant scan --top 8 --format json
git diff --check
```

Also ran a changed-file sensitive-word scan including untracked files. No credential values were found.

## Verification Result

- `npm.cmd test -- tests/unit/marketBrowser.test.ts`: passed, 5 tests.
- `npm.cmd run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm.cmd run lint`: passed.
- `npm.cmd test`: passed, 8 files and 42 tests.
- `npm.cmd run build`: passed and generated all current app/API routes, including `/market/[assetId]` and `/api/market/[assetId]`.
- `data audit --remote --format json`: passed and reported `remoteComparison.status = not_configured` because `DATABASE_URL` is absent.
- `sources validate --format json`: passed; POE2Scout and poe2db returned ok, poe.ninja remained degraded with HTTP 400 validation errors, reference-only sources remained degraded/disabled as expected.
- `quant scan --top 8 --format json`: passed and returned all expected signal families in the top 8 scan output.
- `git diff --check`: passed with CRLF conversion warnings only.

## Strategy Test Result

Existing market browser tests passed. The new test verifies hourly asset history aggregates into day-sorted open, high, low, close, and summed volume bars.

## UI / Browser Verification

`npm.cmd run build` passed for `/market/[assetId]` and `/api/market/[assetId]`. Production Vercel smoke verification should be run after deploying this checkpoint.

## Known Risks

- Cloud Postgres remains unverified because `DATABASE_URL` is not configured.
- Daily OHLC currently uses cache-derived asset history until league history is persisted and queried from Postgres.
- Source `quantity` is treated as a volume proxy because source feeds do not expose uniform executed-trade volume.

## Next Checkpoint

Once Cloud Postgres credentials are configured, verify persisted daily asset history against warehouse tables. If credentials remain unavailable, continue improving cache-backed market research, scanner filters, and historical visualization surfaces.

## Commit Hash

Implementation commit: `f438075913a2d302aa037fa4347804d5ed7def96`

## Git Tag

`phase-3-asset-daily-ohlc`
