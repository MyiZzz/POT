# Phase 4 Checkpoint: Ponytail Ultra Closure

## Scope

Phase 4 - aggressive Ponytail ultra slimming refactor across the required local-first lanes.

This closure checkpoint summarizes the verified ultra-run cuts after the earlier medium Ponytail refactor. The run stayed local-first, preserved public CLI/API/UI behavior, avoided schema/data changes, and left production/Vercel work out of scope.

## Line Counts

| Measure | Start Of Ultra Run | Final | Delta |
| --- | ---: | ---: | ---: |
| `src/` tracked source lines | 33,418 | 33,103 | -315 |
| `src/` non-empty lines | 31,345 | 31,046 | -299 |
| `tests/` tracked test lines | 20,156 | 20,156 | 0 |

## Verified Checkpoints

| Commit | Checkpoint | Primary Lane | Source Delta |
| --- | --- | --- | ---: |
| `4890764` | `phase-4-ponytail-ultra-api-response-helper-20260628.md` | API response handling | -165 |
| `f9f1839` | `phase-4-ponytail-ultra-backtest-href-helper-20260628.md` | UI query/link helpers | -86 |
| `8dc849a` | `phase-4-ponytail-ultra-redacted-csv-helper-20260628.md` | CLI/phase/report CSV redaction | -10 |
| `3b438d8` | `phase-4-ponytail-ultra-production-smoke-missing-endpoint-20260628.md` | Ingestion/production smoke orchestration | -43 |
| `e281c41` | `phase-4-ponytail-ultra-report-csv-redaction-reuse-20260628.md` | Report CSV formatting | -6 |
| `d4ced33` | `phase-4-ponytail-ultra-quant-backtest-lookup-20260628.md` | Quant/backtest helper cleanup | -5 |

## Required Lane Ledger

| Lane | Result |
| --- | --- |
| 1. CLI entrypoint and command/report assembly | Shared redacted CSV helper replaced CLI-local CSV redaction helpers without public command changes. |
| 2. Phase verification and audit report builders | Phase verifier now recognizes `apiReportResponse` Markdown/CSV responses after the API helper collapse. |
| 3. API routes and JSON/Markdown/CSV response handling | Repeated attachment `NextResponse` construction collapsed into `apiReportResponse` across report-export routes. |
| 4. DB audit, sync, status, migrations, and ingestion orchestration | Production smoke missing-endpoint builders collapsed; final DB status/audit/sync checks passed with the known stale-remote warning. |
| 5. Report generation, CSV/Markdown helpers, export formatting | Report CSV redaction now reuses the shared helper while preserving spreadsheet-safe `csvCell` escaping. |
| 6. UI pages/components with duplicated query parsing, tables, and state | Backtest page href builders collapsed into one local `quantReplayHref` while preserving preset/filter semantics. |
| 7. Strategy, graph, benchmark, ranking, and playbook helpers | Audited; no high-return behavior-safe cut was found. `passesFreshness` stayed as a named predicate because inlining made the scanner filter less clear for negligible savings. |
| 8. Quant, signal, backtest, and persisted run helpers | Quant backtest one-call wrappers removed and per-window asset lookup maps reused. |
| 9. Source adapters, storage, market browser, and asset research helpers | Audited; POE2Scout pair-liquidity reuse was tried, measured, and reverted because it added a line and did not improve the focused source-suite timing. |
| 10. Tests, fixtures, config, scripts, docs, final verification, tag, push | All checkpoints were documented and pushed; final verification passed locally. |

## Rejected Or Deferred Candidates

| Candidate | Evidence | Result |
| --- | --- | --- |
| Generate the main production smoke `ENDPOINTS` array from compact route tuples. | Tests assert endpoint ids, paths, content types, and body markers closely; the explicit list is easier to audit for the smoke contract. | Rejected. |
| Replace ingestion/CLI CSV helpers with existing `csvCell`. | `csvCell` adds spreadsheet-formula escaping that those exports did not previously apply. | Rejected to preserve behavior. |
| Add database URL redaction to scheduler CSV evidence. | Existing scheduler helper only masked secret assignments; broadening redaction would be a behavior change. | Deferred. |
| Inline `passesFreshness`. | One-call wrapper, but it keeps scanner filtering readable and tests already focus the predicate behavior through `filterStrategiesForScanner`. | Rejected as a micro-cut. |
| Reuse POE2Scout normalized pair liquidity through sort and edge construction. | Baseline `tests/unit/sources.test.ts`: 2.56s Vitest / 2.851s wall. Trial: 2.56s Vitest / 2.975s wall and +1 source line. | Reverted. |

## Final Verification

Final checks after all pushed slices:

- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `time npm test`: passed, 40 files / 530 tests, 55.475s total.
- `time npm run build`: passed, 8.382s total.
- `npm run db:local:ps`: `pot-postgres-local` healthy on `127.0.0.1:55432`.
- `npm run cli -- db status --local`: passed; local warehouse connected, 18 public tables, no missing POT tables.
- `time npm run cli -- data audit --local --format markdown`: passed, 10.550s total; status remains `stale_remote`.
- `npm run cli -- sync status --local --format markdown`: passed; same `stale_remote` comparison.
- `time npm run cli -- phase verify --local-only --include-unit-tests --format markdown`: passed, 27 passed / 1 warning / 0 blocked, 1:05.95 total.
- `codegraph status`: index up to date before this documentation-only closure.

## Risks And Notes

- The remaining warning is intentional local state drift: local cache latest snapshot hour `2026-06-27T19:00:00.000Z`, warehouse latest snapshot hour `2026-06-26T19:00:00.000Z`. The run did not write warehouse rows just to make checks greener.
- No production deployment, Vercel work, Cloud Postgres setup, schema redesign, public route rename, public command rename, DB data deletion, strategy math change, or backtest semantic change was performed.
- Existing `agents.md` and `goal.md` remain separate pre-existing local rule/goal edits and were not committed in this closure run.
