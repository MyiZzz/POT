# Phase 4 Checkpoint: Ponytail Ultra Production Smoke Missing Endpoint Helper

## Scope

Phase 4 - Ponytail ultra slimming, lane 4: DB audit, sync, status, migrations, and ingestion orchestration.

This checkpoint collapses four duplicate production smoke missing-endpoint builders into one helper. It preserves the existing failed endpoint shape used when no market asset key or strategy id is available from the earlier smoke responses.

## Line Counts

| Measure | Before This Slice | After This Slice | Delta |
| --- | ---: | ---: | ---: |
| `src/` tracked source lines | 33,157 | 33,114 | -43 |
| `src/` non-empty lines | 31,093 | 31,053 | -40 |
| `tests/` tracked test lines | 20,156 | 20,156 | 0 |
| `src/lib/ingestion/productionSmoke.ts` | 1,476 | 1,433 | -43 |

Compared with the start of the ultra run, tracked `src/` source is down from 33,418 to 33,114 lines.

## Files Changed

- `src/lib/ingestion/productionSmoke.ts`

Files deleted: none.

Files merged: duplicate missing endpoint builders for market asset, market asset page, market asset history, and strategy detail endpoints.

## Candidate Ledger

| Lane | Candidate | Safety Evidence | Result |
| --- | --- | --- | --- |
| Production smoke orchestration | Collapse duplicate missing-endpoint builders into one `missingEndpoint` helper. | `tests/unit/productionSmoke.test.ts` covers missing market asset and strategy detail endpoint paths, ids, status, and error handling. Typecheck, lint, and build passed. | Done, -43 tracked source lines. |
| Production smoke declarations | Generate the main `ENDPOINTS` array from compact route tuples. | Rejected for this slice because tests assert endpoint ids/paths/content types heavily, and the explicit list is easier to audit than generated ids for the public smoke contract. | Rejected to preserve clarity. |

## Verification

Post-change checks:

- `npm run typecheck`: passed.
- `npm test -- tests/unit/productionSmoke.test.ts`: passed, 1 file / 16 tests.
- `npm run lint`: passed.
- `time npm run build`: passed, 6.009s total.
- `git diff --check`: passed.
- `codegraph status`: index up to date.

## Risks And Notes

- No live endpoint probe id, path, expected status, expected content type, body marker, public route, or network behavior changed.
- The helper is intentionally generic only for failed endpoint objects; successful endpoint probe declarations remain explicit.
- Existing `agents.md` and `goal.md` remain separate pre-existing local rule/goal edits and are not counted as runtime slimming evidence here.

## Next Cuts

- Lane 5: inspect `src/lib/reports/csv.ts` for repeated report rendering only where a helper removes real duplication without changing formula escaping.
- Lane 7/8: inspect strategy and quant one-call wrappers; skip micro-cuts that do not improve readability or safety.
