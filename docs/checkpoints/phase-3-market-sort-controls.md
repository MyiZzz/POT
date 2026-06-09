# Checkpoint: phase-3-market-sort-controls

## Phase

Phase 3: Market browser and historical charts.

## Objective

Improve the market browser as a research table by adding URL-selectable sorting across market dimensions that matter for scanning and comparison.

## Completed Work

- Added `MarketSortKey` support for `volume`, `price`, `updated`, `confidence`, and `name`.
- Added safe parsing for the `sort` URL parameter.
- Added deterministic market asset sorting without mutating the original asset list.
- Wired `/market` to apply sorting after category/search filters and before the visible row limit.
- Added a Sort control to the market filter form.
- Preserved selected sort in category links and the all-category link.
- Added a status metric showing the active sort mode.
- Updated README market browser documentation.
- Added unit coverage for sort parsing and sort behavior.

## Changed Files

- `README.md`
- `src/app/market/page.tsx`
- `src/lib/market/browser.ts`
- `tests/unit/marketBrowser.test.ts`

## Database Migrations

None.

## Commands Run

```bash
npm.cmd test -- tests/unit/marketBrowser.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run cli -- sources validate --format json
npm.cmd run cli -- data audit --remote --format json
npm.cmd exec -- tsx - <market-page-smoke>
git diff --check
```

Also ran a changed-file sensitive-word scan. No actual credential values were found.

## Verification Result

- `npm.cmd test -- tests/unit/marketBrowser.test.ts`: passed, 6 tests.
- `npm.cmd run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm.cmd run lint`: passed.
- `npm.cmd test`: passed, 8 files and 49 tests.
- `npm.cmd run build`: passed and generated all current app/API routes.
- `sources validate --format json`: passed. POE2Scout and poe2db returned ok; poe.ninja remained degraded with HTTP 400 validation errors; reference-only sources remained degraded/disabled as expected.
- `data audit --remote --format json`: passed and reported `remoteComparison.status = not_configured`.
- Market page smoke with `sort=price`, `unit=div`, and `q=orb`: rendered successfully.
- `git diff --check`: passed.

## Strategy Test Result

Not strategy-specific. Existing strategy and scanner tests passed as part of the full suite.

## UI / Browser Verification

`npm.cmd run build` passed. Production smoke should verify `/market?sort=price&unit=div&q=orb` returns 200 and includes the Sort control plus selected option after Vercel deployment.

## Known Risks

- Cloud Postgres remains unverified because `DATABASE_URL` is not configured.
- Sorting uses the current snapshot cache; once Cloud Postgres is enabled, market sort behavior should be checked against DB-backed historical rows.
- The market table still does not render source-provided icons because the current normalized snapshot model does not expose icon URLs.

## Next Checkpoint

Continue Phase 3 market browser work by adding shareable volume/liquidity filters or exposing icon URLs in the normalized asset model once source payload coverage is confirmed.

## Commit Hash

Implementation commit: `7d3f303daada05ded76110e03b261db78081d67a`

## Git Tag

`phase-3-market-sort-controls`
