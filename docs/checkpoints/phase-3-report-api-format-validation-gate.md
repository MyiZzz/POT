# Phase 3 Report API Format Validation Gate

- checkpoint name: phase-3-report-api-format-validation-gate
- phase: Phase 3 - Market Browser And Historical Charts
- objective: Make report/export APIs reject unsupported `format` values instead of silently falling back to JSON.
- commit hash: db0fd1425e1dffafd53ee1d42360d0cb206573ea
- git tag: phase-3-report-api-format-validation-gate

## Completed Work

- Reused the shared `apiReportFormat` and `unknownApiReportFormat` helper across remaining report APIs.
- Removed local format parsers from ingestion, sources, market, asset detail, asset history, quant, and quant backtest APIs.
- Rejected unknown formats before loading market state, ingestion status, live source validation, or quant reports.
- Preserved existing JSON, Markdown, `md`, and CSV export behavior.
- Added regression coverage for `format=yaml` on:
  - `/api/ingestion`
  - `/api/sources`
  - `/api/market`
  - `/api/market/[assetId]`
  - `/api/market/[assetId]/history`
  - `/api/quant`
  - `/api/quant/backtest`

## Changed Files

- `src/app/api/ingestion/route.ts`
- `src/app/api/sources/route.ts`
- `src/app/api/market/route.ts`
- `src/app/api/market/[assetId]/route.ts`
- `src/app/api/market/[assetId]/history/route.ts`
- `src/app/api/quant/route.ts`
- `src/app/api/quant/backtest/route.ts`
- `src/lib/quant/view.ts`
- `tests/unit/ingestionApi.test.ts`
- `tests/unit/sourcesApi.test.ts`
- `tests/unit/marketApi.test.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/ingestionApi.test.ts tests/unit/sourcesApi.test.ts tests/unit/marketApi.test.ts tests/unit/quantSignals.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
```

## Verification Result

- Focused API format tests: 4 files passed, 61 tests passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 488 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan on changed diff: no matches.

## Strategy Test Result

- Not strategy-math specific; quant API export contract stayed covered by `tests/unit/quantSignals.test.ts`.

## UI/Browser Verification

- Not applicable; API contract only.

## Known Risks

- Clients using unsupported API `format` values now receive `400 unknown_format` instead of JSON fallback.
- Vercel deployment configuration remains intentionally deferred until the local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; prioritize small, testable gaps in CLI/API/report contracts before returning to Vercel configuration.
