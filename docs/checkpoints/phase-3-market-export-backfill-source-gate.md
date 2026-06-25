# Phase 3 Market Export And Backfill Source Gate

- checkpoint name: phase-3-market-export-backfill-source-gate
- phase: Phase 1 + Phase 3 - Local Data And Market Browser Contracts
- objective: Keep market API exports aligned with the selected market view and reject typoed local backfill source IDs before zero-row reports can look successful.
- commit hash: b38a0180e0c974c564a12b24f203d20fd0e6ce9b
- git tag: phase-3-market-export-backfill-source-gate

## Completed Work

- Parsed `unit` and `sort` in `/api/market` with the same helpers used by the market page.
- Sorted JSON, Markdown, and CSV market API exports with `sortMarketAssets(filteredAssets, sort, unit)`.
- Added `unit` and `sort` metadata to market JSON and Markdown exports.
- Appended selected-view CSV fields: `selected_sort`, `selected_unit`, `selected_unit_price`, `selected_spread_percent`, `spread_low_source`, and `spread_high_source`.
- Rejected unknown `data backfill --source` values with clean CLI output before building or persisting a backfill report.

## Changed Files

- `src/app/api/market/route.ts`
- `src/lib/reports/markdown.ts`
- `src/lib/reports/csv.ts`
- `src/cli/index.ts`
- `tests/unit/marketApi.test.ts`
- `tests/unit/cli.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/marketApi.test.ts
npm.cmd test -- tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- src/app/api/market/route.ts src/lib/reports/markdown.ts src/lib/reports/csv.ts src/cli/index.ts tests/unit/marketApi.test.ts tests/unit/cli.test.ts | Select-String -Pattern 'postgres://|postgresql://|DATABASE_URL=|POT_LOCAL_DATABASE_URL=|api[_-]?key=|secret=|token=|password=' -CaseSensitive:$false
```

## Verification Result

- Focused market API tests: 15 passed.
- Focused CLI tests: 67 passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 492 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan found only a new `postgres://` anti-leak assertion, no credential values.

## Strategy Test Result

- Not strategy-math specific.

## UI/Browser Verification

- Not browser-rendered in this checkpoint.
- API tests verify that `/api/market?category=currency&unit=chaos&sort=spread` returns assets in the same order as the shared market page sorter.

## Known Risks

- Market CSV exports now append columns; existing columns are unchanged.
- Vercel deployment configuration remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening, prioritizing small CLI/API/report contract gaps found by multi-agent scans.
