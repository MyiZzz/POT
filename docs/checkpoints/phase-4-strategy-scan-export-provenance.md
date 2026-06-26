# Phase 4 Strategy Scan Export Provenance

- checkpoint name: phase-4-strategy-scan-export-provenance
- phase: Phase 4 - Long-Term Quant Signal Engine
- objective: Keep strategy scanner CSV, Markdown, and JSON exports traceable to the filters and graph caps that produced them.
- commit hash: fef1834b2bc2dc42f888894106406d135fac8b60
- git tag: phase-4-strategy-scan-export-provenance

## Completed Work

- Added optional scanner export context to `strategiesCsv`.
- Appended strategy scan context columns to API CSV exports without changing existing non-context CSV callers.
- Added filter, pool, and graph-cap provenance lines to API Markdown exports.
- Added explicit `graphCaps`, `top`, and `pool` fields to strategy scan JSON responses.
- Extended strategy API tests to assert provenance parity across JSON, Markdown, and CSV exports.

## Changed Files

- `src/app/api/strategies/route.ts`
- `src/lib/reports/csv.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/strategies.test.ts -t "exports scanner strategies from the API route as markdown and csv"
npm.cmd test -- tests/unit/strategies.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- src/app/api/strategies/route.ts src/lib/reports/csv.ts tests/unit/strategies.test.ts | Select-String -Pattern "SECRET|TOKEN|DATABASE_URL=|postgres://|password|Bearer" -CaseSensitive
```

## Verification Result

- Focused strategy export test: 1 passed, 37 skipped.
- Strategy test file: 38 passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 509 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan: no matches.

## Export Verification

- Strategy scan Markdown now includes normalized filter family, ROI, liquidity, pool, freshness, source, risk, type, and graph-cap context.
- Strategy scan CSV now includes filter, count, family-summary, pool, and graph-cap columns.
- Strategy scan JSON now includes `graphCaps`, `top`, and `pool` beside the existing filters and counts.

## Known Risks

- CSV context columns are appended to the right edge of API strategy scan exports; strict consumers should read headers instead of relying on a fixed column count.
- Vercel deployment configuration remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; run a fresh read-only scan before choosing the next small fix.
