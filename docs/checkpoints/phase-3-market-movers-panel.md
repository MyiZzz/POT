# Checkpoint: phase-3-market-movers-panel

## Phase

Phase 3: Market Browser Optimization

## Objective

Add category-level market movers to the market browser so filtered market views expose price momentum, downside movement, and volume-proxy expansion without requiring users to open each asset detail page.

## Completed Work

- Added market mover calculations from existing asset price history and quantity proxies.
- Added deterministic mover buckets for gainers, decliners, and volume expansion.
- Added a `MarketMoversPanel` to `/market`.
- The movers panel honors the current category/search filter and preserves the selected price unit when linking to asset detail pages.
- Added responsive mover panel styling for desktop three-column and mobile single-column layouts.
- Added unit coverage for mover sorting and quantity expansion logic.

## Changed Files

- `docs/checkpoints/phase-3-market-movers-panel.md`
- `src/app/globals.css`
- `src/app/market/page.tsx`
- `src/components/MarketMoversPanel.tsx`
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

- Targeted market browser tests passed: 1 file, 10 tests.
- Full unit suite passed: 16 files, 158 tests.
- Typecheck passed.
- Lint passed.
- Production build passed.
- `git diff --check` passed.
- Secret scan found only documented environment variable names and placeholders.

## UI / Browser Verification

Local production server verification used:

```bash
npm.cmd run start -- -p 3019
```

with `POE2ARB_STORAGE=file`.

HTTP verification result:

```json
{
  "pageStatus": 200,
  "hasMarketMovers": true,
  "hasCategoryHeading": true,
  "hasGainers": true,
  "hasDecliners": true,
  "hasVolumeExpansion": true,
  "hasChaosMoverLink": true,
  "hasSpreadHeader": true
}
```

The smoke check covered `/market?category=currency&unit=chaos&sort=spread` and confirmed the market movers panel renders beside the existing source-spread table workflow.

## Known Risks

- Mover calculations use available file/cache history until the cloud warehouse is configured; full season-level history still requires Postgres.
- Quantity is a market-data proxy, not guaranteed filled trade volume.
- Phase 1 production readiness remains blocked by external requirements: `DATABASE_URL`, remote/local sync configuration, and hourly Vercel cron plan support.

## Next Checkpoint

Continue Phase 4 by surfacing long-term quant movers on the dashboard, or extend the market browser with mover filters once warehouse history is available.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-3-market-movers-panel-prod`
