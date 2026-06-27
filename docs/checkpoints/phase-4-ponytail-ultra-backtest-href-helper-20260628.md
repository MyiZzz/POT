# Phase 4 Checkpoint: Ponytail Ultra Backtest Href Helper

## Scope

Phase 4 - Ponytail ultra slimming, lane 6: UI pages/components with duplicated query parsing, tables, and state handling.

This checkpoint removes near-duplicate quant/backtest href builders from the backtest page. It preserves existing query-string semantics, including the distinction between preset-first export links and family/label drilldown filter links.

## Line Counts

| Measure | Before This Slice | After This Slice | Delta |
| --- | ---: | ---: | ---: |
| `src/` tracked source lines | 33,253 | 33,167 | -86 |
| `src/` non-empty lines | 31,179 | 31,095 | -84 |
| `tests/` tracked test lines | 20,156 | 20,156 | 0 |
| `src/app/backtest/page.tsx` | 713 | 627 | -86 |

Compared with the start of the ultra run, tracked `src/` source is down from 33,418 to 33,167 lines.

## Files Changed

- `src/app/backtest/page.tsx`

Files deleted: none.

Files merged: none.

## Candidate Ledger

| Lane | Candidate | Safety Evidence | Result |
| --- | --- | --- | --- |
| UI pages | Collapse five local href builders (`withBacktestPreset`, `backtestReplayHref`, `backtestReplayFilterHref`, `quantSignalHref`, `quantBacktestExportHref`) into one local `quantReplayHref`. | `tests/unit/backtestPage.test.ts` and `tests/unit/quantPage.test.ts` cover rendered API/export/filter hrefs, including preset/category/format combinations. Typecheck, lint, and build passed. | Done, -86 tracked runtime source lines. |
| UI pages | Move quant href building into `src/lib/quant/view.ts`. | Rejected for this slice because only the backtest page needed the merged semantics; exporting a configurable app-link builder would broaden ownership without removing more code. | Rejected as over-abstraction. |
| CSV reports | Replace repeated one-line CSV row rendering calls with a shared helper. | Static scan found mostly one-line-to-one-line replacements. | Deferred; too small unless paired with a real CSV escaping consolidation. |

## Verification

Post-change checks:

- `npm run typecheck`: passed.
- `npm test -- tests/unit/backtestPage.test.ts tests/unit/quantPage.test.ts`: passed, 2 files / 12 tests.
- `npm run lint`: passed.
- `time npm run build`: passed, 5.747s total.
- `git diff --check -- src/app/backtest/page.tsx`: passed.
- `codegraph status`: index up to date.

## Risks And Notes

- No API route, CLI command, DB schema, strategy math, backtest calculation, or stored data changed.
- The helper keeps `preferPreset` explicit because export links and drilldown filter links intentionally handle preset/family/label differently.
- Existing `agents.md` and `goal.md` remain separate pre-existing local rule/goal edits and are not counted as runtime slimming evidence here.

## Next Cuts

- Lane 1: inspect `src/cli/index.ts` for CLI-local CSV redaction helpers and command/report duplication with snapshot tests.
- Lane 2: inspect `src/lib/ingestion/phase1Verification.ts` for repeated evidence/action rendering.
- Lane 5: inspect `src/lib/reports/csv.ts` only where a helper deletes more than one-line wrappers or unifies escaping safely.
