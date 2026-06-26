# Phase 4 Strategy Scan Empty CSV Provenance

- checkpoint name: phase-4-strategy-scan-empty-csv-provenance
- phase: Phase 4 - Long-Term Quant Signal Engine
- objective: Preserve scanner filter and graph-cap provenance in CSV exports even when filters return zero strategies.
- commit hash: ea0d5612f4a4d8c497daa8c2d75869818c78947d
- git tag: phase-4-strategy-scan-empty-csv-provenance

## Completed Work

- Added a `scan_row_type` context column to strategy scan CSV exports that include scanner context.
- Kept normal strategy result rows marked as `strategy`.
- Added a single `scan_context` metadata row when a context-backed scanner CSV has no strategy rows.
- Added CSV parsing assertions for context columns instead of relying on comma substring checks.
- Added API coverage for a zero-result strategy scan CSV export.

## Changed Files

- `src/lib/reports/csv.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/strategies.test.ts -t "scanner CSV provenance"
npm.cmd test -- tests/unit/strategies.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- src/lib/reports/csv.ts tests/unit/strategies.test.ts | Select-String -Pattern "SECRET|TOKEN|DATABASE_URL=|postgres://|password|Bearer" -CaseSensitive
```

## Verification Result

- Focused zero-result CSV provenance test: 1 passed, 38 skipped.
- Strategy test file: 39 passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 510 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan: no matches.

## Export Verification

- A zero-result filtered scanner CSV now has one metadata row with `scan_row_type=scan_context`.
- The metadata row preserves `filtered_count=0`, normalized filters, `filter_top`, `filter_pool`, and graph cap values.
- Strategy rows still preserve the same context fields with `scan_row_type=strategy`.

## Known Risks

- Context-backed strategy scan CSV exports now include one appended context column, `scan_row_type`.
- CSV consumers should continue reading by header rather than fixed column count.
- Vercel deployment configuration remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; likely next low-risk candidates are CLI graph-cap bounds or market price sort unit parity.
