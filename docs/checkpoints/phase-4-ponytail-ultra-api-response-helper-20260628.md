# Phase 4 Checkpoint: Ponytail Ultra API Response Helper

## Scope

Phase 4 - Ponytail ultra slimming, lane 3: API routes and repeated JSON/Markdown/CSV response handling.

This checkpoint removes duplicated attachment-response boilerplate from API routes while preserving the public API route names, response bodies, status codes, `content-type`, and `content-disposition` behavior.

## Line Counts

| Measure | Before | After | Delta |
| --- | ---: | ---: | ---: |
| `src/` tracked source lines | 33,418 | 33,253 | -165 |
| `src/` non-empty lines | 31,345 | 31,179 | -166 |
| `tests/` tracked test lines | 20,156 | 20,156 | 0 |

Largest runtime files after this slice:

- `src/cli/index.ts`: 4,149 lines
- `src/lib/ingestion/phase1Verification.ts`: 2,353 lines
- `src/lib/reports/csv.ts`: 1,677 lines
- `src/lib/ingestion/productionSmoke.ts`: 1,487 lines
- `src/lib/ingestion/deploymentEnvAudit.ts`: 1,265 lines

## Files Changed

- Added `apiReportResponse` in `src/app/api/reportFormat.ts`.
- Replaced repeated attachment `NextResponse` header blocks in API route files:
  - `src/app/api/backtest/route.ts`
  - `src/app/api/backtest/history/route.ts`
  - `src/app/api/ingestion/route.ts`
  - `src/app/api/market/route.ts`
  - `src/app/api/market/[assetId]/route.ts`
  - `src/app/api/market/[assetId]/history/route.ts`
  - `src/app/api/quant/route.ts`
  - `src/app/api/quant/backtest/route.ts`
  - `src/app/api/sources/route.ts`
  - `src/app/api/strategies/route.ts`
  - `src/app/api/strategies/[id]/route.ts`
  - `src/app/api/strategies/benchmark/route.ts`

Files deleted: none.

Files merged: none.

## Candidate Ledger

| Lane | Candidate | Safety Evidence | Result |
| --- | --- | --- | --- |
| API routes | Collapse duplicated Markdown/CSV attachment response headers into `apiReportResponse`. | Route tests cover unknown formats, Markdown/CSV headers, attachment filenames, 404 status cases, and API response bodies. Static scan confirms attachment headers now live in one helper. | Done, -165 tracked runtime source lines. |
| CLI/report assembly | Reuse one API-style response helper in CLI. | Not applicable; CLI does not produce `NextResponse`. | Rejected as wrong abstraction boundary. |
| CLI CSV helpers | Consolidate CLI-local CSV escaping with shared CSV helpers. | Existing CLI CSV redaction differs from report CSV escaping; needs a focused CLI snapshot before changing credential-redaction output. | Deferred. |

## Verification

Startup and baseline before edits:

- `npm ci`: passed; npm audit still reports 4 known vulnerabilities.
- `npm run db:local:up`: passed; `pot-postgres-local` already running.
- `npm run db:local:ps`: passed; local Postgres healthy on `127.0.0.1:55432`.
- `npm run cli -- db status --local`: passed.
- `npm run cli -- data audit --local --format markdown`: passed with `stale_remote` cache/warehouse drift.
- `npm run cli -- sync status --local --format markdown`: passed with the same `stale_remote` drift.
- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `time npm test`: passed, 40 files / 530 tests, 1:01.04 total.
- `time npm run build`: passed, 5.396s total.
- `time npm run cli -- data audit --local --format markdown`: passed, 10.499s total.
- `time npm run cli -- phase verify --local-only --format markdown`: passed, 27 passed / 1 warning / 0 blocked, 1:00.62 total.

Post-change checks:

- `npm run typecheck`: passed.
- `npm test -- tests/unit/sourcesApi.test.ts tests/unit/ingestionApi.test.ts tests/unit/marketApi.test.ts tests/unit/backtestApi.test.ts tests/unit/backtest.test.ts tests/unit/strategies.test.ts tests/unit/quantSignals.test.ts`: passed, 7 files / 121 tests.
- `npm run lint`: passed.
- `time npm run build`: passed, 5.625s total.

## Risks And Notes

- The only live warning is local cache / warehouse drift: local cache snapshot hour `2026-06-27T19:00:00.000Z`, warehouse snapshot hour `2026-06-26T19:00:00.000Z`. Per project rules, this checkpoint did not write warehouse rows.
- No public route names, CLI names, strategy math, backtest semantics, DB schema, or data rows were changed.
- `agents.md` and `goal.md` were already modified before this code slice and are intentionally not counted as runtime slimming evidence here.

## Next Cuts

- Lane 1: inspect `src/cli/index.ts` for safe one-boundary CSV/report helper consolidation after characterizing CLI redaction output.
- Lane 2: inspect `src/lib/ingestion/phase1Verification.ts` report assembly for duplicated evidence/action rendering.
- Lane 5: inspect `src/lib/reports/csv.ts` for repeated `[header, ...rows].map((row) => row.map(csvCell).join(","))` endings that can share an existing helper without changing CSV output.
