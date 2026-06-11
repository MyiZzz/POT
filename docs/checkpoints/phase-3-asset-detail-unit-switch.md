# Checkpoint: phase-3-asset-detail-unit-switch

## Phase

Phase 3: Market Browser Optimization

## Objective

Make asset detail pages honor the same Exalted / Divine / Chaos price unit workflow as the market browser list, and fix locale URL generation for links that already include query parameters.

## Completed Work

- Added an asset detail price-unit switch for Exalted, Divine, and Chaos.
- Added all three normalized price quotes to the asset detail status metrics.
- Added selected-unit values to the source comparison table while keeping Exalted as the normalized baseline.
- Promoted price unit labels and quote construction into shared market browser helpers.
- Reused the shared price unit label in the market table column header.
- Fixed Traditional Chinese locale links so existing query strings append `&lang=zh-Hant` instead of a second `?`.
- Added local-only layout styles for the asset detail unit strip and six-metric status row.

## Changed Files

- `docs/checkpoints/phase-3-asset-detail-unit-switch.md`
- `src/app/globals.css`
- `src/app/market/[assetId]/page.tsx`
- `src/components/MarketTable.tsx`
- `src/lib/i18n.ts`
- `src/lib/market/browser.ts`
- `tests/unit/i18n.test.ts`
- `tests/unit/marketBrowser.test.ts`

## Runtime Data Updated

No runtime market data was intentionally changed by this checkpoint.

## Database Migrations

None.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/marketBrowser.test.ts tests/unit/i18n.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent test -- tests/unit/cli.test.ts
npm.cmd --silent test
npm.cmd --silent run build
```

The first full test run was executed in parallel with the production build and timed out in `tests/unit/cli.test.ts`. The same CLI file passed when rerun by itself, and the full suite passed when rerun sequentially.

## Verification Result

- Targeted market/i18n tests passed: 2 files, 9 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed sequentially: 16 files, 155 tests.
- Production build passed.
- `git diff --check` passed.
- Secret scan found only documented environment variable names and placeholders.

## UI / Browser Verification

Local production server verification used:

```bash
npm.cmd run start -- -p 3016
```

with `POE2ARB_STORAGE=file`.

HTTP verification result:

```json
{
  "assetKey": "poe2scout:divine",
  "apiAssetCount": 38,
  "detailPage": {
    "status": 200,
    "unit": "chaos",
    "hasPriceUnitLabel": true,
    "hasExalted": true,
    "hasDivine": true,
    "hasChaos": true,
    "hasChaosMetric": true,
    "hasSelectedSourceUnit": true
  },
  "marketPage": {
    "path": "/market?category=currency&unit=chaos",
    "status": 200
  }
}
```

The HTML renderer emits React text separators such as `Chaos<!-- --> price`; the smoke check inspected the rendered HTML and confirmed the Chaos unit control, status metric, and source comparison unit text were present.

## Known Risks

- Asset detail charts still use Exalted-normalized histories; this checkpoint only adds selected-unit quotes and comparison values.
- Price unit conversion depends on the source snapshots providing `priceDiv` and `priceChaos`; missing source values still render as `n/a`.
- Phase 1 production readiness remains blocked by external requirements: `DATABASE_URL`, remote/local sync configuration, and hourly Vercel cron plan support.

## Next Checkpoint

Continue Phase 3 by adding deeper market-browser drilldowns, such as category-level movers, richer source-delta highlighting, or asset detail chart unit switching once reliable non-Ex history is available.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-3-asset-detail-unit-switch-prod`
