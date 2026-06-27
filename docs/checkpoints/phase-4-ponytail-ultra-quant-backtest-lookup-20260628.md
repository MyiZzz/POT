# Phase 4 Checkpoint: Ponytail Ultra Quant Backtest Lookup

## Scope

Phase 4 - Ponytail ultra slimming, lane 8: quant, signal, backtest, and persisted run helpers.

This checkpoint removes two pure one-call wrappers from quant backtest state building and precomputes per-window asset lookup maps once before evaluating selected signals. It preserves the existing asset lookup order: asset key first, then asset name plus category fallback.

## Line Counts

| Measure | Before This Slice | After This Slice | Delta |
| --- | ---: | ---: | ---: |
| `src/` tracked source lines | 33,108 | 33,103 | -5 |
| `src/` non-empty lines | 31,049 | 31,046 | -3 |
| `tests/` tracked test lines | 20,156 | 20,156 | 0 |
| `src/lib/quant/backtest.ts` | 417 | 412 | -5 |

Compared with the start of the ultra run, tracked `src/` source is down from 33,418 to 33,103 lines.

## Files Changed

- `src/lib/quant/backtest.ts`

Files deleted: none.

Files merged: `pricePointKey` and `historyThrough` were inlined into their only callers.

## Candidate Ledger

| Lane | Candidate | Safety Evidence | Result |
| --- | --- | --- | --- |
| Quant backtest helpers | Inline `pricePointKey` and `historyThrough`, both pure one-call wrappers. | `tests/unit/quantSignals.test.ts` covers quant report generation, sparse-window backtests, horizon behavior, and drilldowns. Typecheck, lint, and build passed. | Done, -5 tracked source lines. |
| Quant backtest lookup | Precompute `assetLookup` maps once per open/close state window instead of rebuilding them inside `fallbackAsset` for each selected signal. | Lookup precedence stayed asset key first, then asset name/category fallback. Quant tests passed. | Done; allocation pattern improved. |
| Strategy filters | Inline `passesFreshness`. | Rejected because it is a named predicate in a heavily used scanner filter; inlining would make the main filter harder to read for negligible savings. | Rejected as a micro-cut. |

## Verification

Post-change checks:

- `time npm test -- tests/unit/quantSignals.test.ts`: passed, 1 file / 41 tests. Baseline before this slice was 245ms Vitest duration / 0.460s wall; after this slice was 292ms Vitest duration / 0.545s wall, so no measured speedup is claimed.
- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `time npm run build`: passed, 7.163s total.
- `git diff --check`: passed.
- `codegraph sync && codegraph status`: index up to date.

## Risks And Notes

- No signal labels, trade selection, return math, horizon behavior, DB persistence, or report shape changed.
- The lookup-map change is a small allocation cleanup; the focused test timing is too noisy and too short to demonstrate a runtime win.
- Existing `agents.md` and `goal.md` remain separate pre-existing local rule/goal edits and are not counted as runtime slimming evidence here.

## Next Cuts

- Lane 9: inspect source adapter/storage helpers for repeated fallback or redaction logic with existing tests.
- Lane 10: run final verification only after the remaining lanes are either cut or documented as blocked/deferred with evidence.
