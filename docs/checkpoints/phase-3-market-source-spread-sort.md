# Checkpoint: phase-3-market-source-spread-sort

## Phase

Phase 3: Market Browser Optimization

## Objective

Expose selected-unit source-spread evidence directly in the market browser list so multi-source disagreement can be discovered and sorted before opening an asset detail page.

## Completed Work

- Added source-spread summaries to every market asset summary for Exalted, Divine, and Chaos.
- Added a shared `sourceSpreadInUnit` helper for UI and sorting.
- Added `sort=spread` to market browser sorting.
- Market browser sorting now uses the currently selected price unit when sorting by spread.
- Added a Spread column to the market table with percent difference and low-to-high source labels.
- Market table asset links now preserve the selected price unit when opening asset detail pages.
- Increased market table width to keep the added column readable.

## Changed Files

- `docs/checkpoints/phase-3-market-source-spread-sort.md`
- `src/app/globals.css`
- `src/app/market/page.tsx`
- `src/components/MarketTable.tsx`
- `src/lib/market/browser.ts`
- `tests/unit/marketBrowser.test.ts`

## Runtime Data Updated

No runtime market data was intentionally changed by this checkpoint.

## Database Migrations

None.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/marketBrowser.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
git diff --check
```

## Verification Result

- Targeted market browser tests passed: 1 file, 9 tests.
- Full unit suite passed: 16 files, 157 tests.
- Typecheck passed.
- Lint passed.
- Production build passed.
- `git diff --check` passed.
- Secret scan found only documented environment variable names and placeholders.

## UI / Browser Verification

Local production server verification used:

```bash
npm.cmd run start -- -p 3018
```

with `POE2ARB_STORAGE=file`.

HTTP verification result:

```json
{
  "apiAssetCount": 38,
  "sampleAsset": "poe2scout:divine",
  "sampleChaosSpread": 0.009125384894514347,
  "pageStatus": 200,
  "hasSpreadHeader": true,
  "hasSortOption": true,
  "hasSourceSpreadText": true,
  "hasSpreadRoute": true,
  "hasChaosAssetLink": true,
  "hasNeedsTwoQuotesFallback": false
}
```

The smoke check covered `/market?category=currency&unit=chaos&sort=spread` and confirmed the table exposes source-spread evidence and links through to asset details with `unit=chaos` preserved.

## Known Risks

- Source-spread sorting is a research discovery tool, not a promotion rule. Strategy ranking still requires liquidity, persistence, freshness, fee, and risk gates.
- Assets without two positive quotes in the selected unit sort behind priced spreads and render `n/a`.
- Phase 1 production readiness remains blocked by external requirements: `DATABASE_URL`, remote/local sync configuration, and hourly Vercel cron plan support.

## Next Checkpoint

Continue Phase 3 with category-level movers, or continue Phase 4 by surfacing long-term quant movers more directly on the market and dashboard pages.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-3-market-source-spread-sort-prod`
