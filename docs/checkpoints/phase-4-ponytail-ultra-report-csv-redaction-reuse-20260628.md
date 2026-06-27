# Phase 4 Checkpoint: Ponytail Ultra Report CSV Redaction Reuse

## Scope

Phase 4 - Ponytail ultra slimming, lane 5: report generation, CSV/Markdown helpers, and export formatting.

This checkpoint reuses the shared redacted CSV helper from the broader report CSV module. It removes the remaining local database URL and secret-assignment regex from `src/lib/reports/csv.ts` while keeping the existing spreadsheet-safe `csvCell` escaping for report exports.

## Line Counts

| Measure | Before This Slice | After This Slice | Delta |
| --- | ---: | ---: | ---: |
| `src/` tracked source lines | 33,114 | 33,108 | -6 |
| `src/` non-empty lines | 31,053 | 31,049 | -4 |
| `tests/` tracked test lines | 20,156 | 20,156 | 0 |
| `src/lib/reports/csv.ts` | 1,677 | 1,671 | -6 |

Compared with the start of the ultra run, tracked `src/` source is down from 33,418 to 33,108 lines.

## Files Changed

- `src/lib/reports/csv.ts`

Files deleted: none.

Files merged: the local `safeText` and `safeListCell` redaction helpers now reuse `src/lib/reports/redactedCsv.ts`.

## Candidate Ledger

| Lane | Candidate | Safety Evidence | Result |
| --- | --- | --- | --- |
| Report CSV formatting | Reuse shared redacted CSV text/list helpers in `src/lib/reports/csv.ts`. | Existing CSV report tests passed across ingestion, source, market, strategy, backtest API, and sync pull exports. Typecheck, lint, and build passed. | Done, -6 tracked source lines. |
| Report CSV formatting | Replace the local `safeCell` wrapper entirely. | Rejected because `syncPullCsv` intentionally redacts every cell before spreadsheet-safe CSV escaping; keeping the tiny wrapper preserves that behavior. | Rejected to preserve behavior. |
| Benchmark CSV | Replace `benchmarkCsv.ts` local `cell` helper with shared `csvCell`. | Rejected because `csvCell` adds spreadsheet-formula escaping that benchmark CSV did not previously apply. | Rejected to preserve behavior. |

## Verification

Post-change checks:

- `npm run typecheck`: passed.
- `npm test -- tests/unit/ingestionStatus.test.ts tests/unit/sourceReports.test.ts tests/unit/marketBrowser.test.ts tests/unit/strategies.test.ts tests/unit/marketApi.test.ts tests/unit/backtestApi.test.ts tests/unit/ingestionApi.test.ts tests/unit/syncPull.test.ts`: passed, 8 files / 111 tests.
- `npm run lint`: passed.
- `time npm run build`: passed, 6.813s total.
- `git diff --check`: passed.
- `codegraph status`: index up to date.

## Risks And Notes

- No CSV column order, formula escaping, Markdown output, API response shape, strategy math, DB schema, or stored data changed.
- This is intentionally a small reuse cut; adjacent report helpers were left explicit where changing them would alter CSV escaping behavior.
- Existing `agents.md` and `goal.md` remain separate pre-existing local rule/goal edits and are not counted as runtime slimming evidence here.

## Next Cuts

- Lane 7/8: inspect strategy and quant helper wrappers for safe deletions that preserve math semantics.
- Lane 9: inspect source adapter/storage helper duplication only where tests already characterize response-shape drift and cache behavior.
