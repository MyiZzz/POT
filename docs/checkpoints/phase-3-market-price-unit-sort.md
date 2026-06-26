# Phase 3 Market Price Unit Sort

- checkpoint name: phase-3-market-price-unit-sort
- phase: Phase 3 - Market Browser And Historical Charts
- objective: Make market browser price sorting honor the selected display unit.
- commit hash: 94ef0ed4007d4b9f75d4b4f7a3ea15cc53fa58b8
- git tag: phase-3-market-price-unit-sort

## Completed Work

- Changed market asset `price` sorting to compare prices in the selected unit instead of always using Exalted.
- Kept assets without the selected unit price at the end of price-sorted lists.
- Added regression coverage for Chaos-unit price sorting with missing-unit fallback ordering.

## Changed Files

- `src/lib/market/browser.ts`
- `tests/unit/marketBrowser.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/marketBrowser.test.ts -t "sorts market assets"
npm.cmd test -- tests/unit/marketBrowser.test.ts tests/unit/marketApi.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- src/lib/market/browser.ts tests/unit/marketBrowser.test.ts | Select-String -Pattern "SECRET|TOKEN|DATABASE_URL=|postgres://|password|Bearer" -CaseSensitive
```

## Verification Result

- Focused market sort test: 1 passed, 14 skipped.
- Market browser/API tests: 2 files passed, 30 tests passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 510 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan: no matches.

## Browser Verification

- `sort=price&unit=chaos` now sorts by `priceChaos`.
- Assets missing the selected unit price are sorted after assets with that unit price.
- Existing Exalted price sort and tie-break behavior remain unchanged.

## Known Risks

- Market rows may appear in a different order when users select Divine or Chaos units and sort by price; this is the intended behavior.
- Vercel deployment configuration remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; likely next low-risk candidates are CLI graph-cap bounds or scanner page/API filter parity.
