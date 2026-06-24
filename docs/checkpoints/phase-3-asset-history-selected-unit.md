# Phase 3 Asset History Selected Unit

Date: 2026-06-24
Phase: Phase 3
Git tag: `phase-3-asset-history-selected-unit`
Code commit: `c36b38e15ae152e3680a98a715c1681c220d051d`

## Objective

Make asset detail history displays follow the selected Market Browser price unit instead of leaving hourly and daily price history labeled as Exalted-only.

## Completed Work

- Added selected-unit scaling for asset detail hourly price chart data.
- Added selected-unit scaling for asset detail daily close chart data.
- Updated daily OHLC table headers and values to show the active Exalted, Divine, or Chaos unit.
- Kept missing selected-unit quotes honest: charts render empty and OHLC cells render `n/a` if the selected unit cannot be derived.
- Added static render coverage for Chaos asset history labels and converted daily close output.

## Changed Files

- `src/app/market/[assetId]/page.tsx`
- `tests/unit/marketPage.test.ts`

## Database Migrations

- None

## Commands Run

- `npm.cmd test -- tests/unit/marketPage.test.ts`
- `npm.cmd test -- tests/unit/marketBrowser.test.ts`
- `npm.cmd run typecheck`
- `npm.cmd run lint`
- `git diff --check`
- `npm.cmd test`
- `npm.cmd run build`
- Added-line secret keyword scan for the changed page and test files.
- `git ls-files .env.local .env .vercel node_modules .next data/market-state.json data/latest-strategies.json data/latest-backtest.json`

## Verification Result

- Market page tests passed: 3 tests.
- Market browser tests passed: 13 tests.
- Typecheck passed.
- Lint passed.
- Full test suite passed: 34 files, 418 tests.
- Production build passed.
- `git diff --check` passed.
- Added-line secret keyword scan found no new secrets.
- Sensitive file check found no tracked local env, Vercel, build, dependency, or cache artifacts.

## Strategy Test Result

- Not applicable; this change is Market Browser asset detail display behavior.

## UI/Browser Verification

- Static React render test covered `unit=chaos` on the Storm Rune asset detail page.
- The rendered page includes Chaos chart labels, Chaos OHLC headers, and converted daily close value `0.3122`.
- No live browser screenshot was run for this narrow server-rendered text/data display change.

## Known Risks

- Historical Div/Chaos charts are derived by applying the current selected-unit quote ratio to stored Exalted history because the current history model stores historical Ex prices.
- Production deployment remains blocked by missing external Vercel/GitHub configuration.

## Next Checkpoint

- Continue Phase 3 market detail polish, or resolve the missing `VERCEL_TOKEN` and Vercel account availability blockers before expecting production deployment to turn green.
