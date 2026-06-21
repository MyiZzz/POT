# Checkpoint: Phase 3 Asset Detail CSV API Surface

- checkpoint name: phase-3-asset-detail-csv-api-surface
- phase: Phase 3 - Market Browser And Historical Charts
- created at: 2026-06-22T06:32:38+08:00
- implementation commit: b5b5bffec55ada24d57769583b4a24905ca5d2ad
- git tag: phase-3-asset-detail-csv-api-surface

## Objective

Make asset research evidence portable from the read-only asset detail API by adding CSV parity for the market browser's asset detail surface.

## Completed Work

- Added `assetResearchCsv` for asset summary, source comparisons, source spreads, quant signals, daily OHLC bars, volume points, related strategies, and raw source references.
- Added `assetResearchNotFoundCsv` so `format=csv` keeps CSV content type on missing asset lookups.
- Extended `/api/market/[assetId]` to accept `format=csv` and return `text/csv` with an asset-specific research filename.
- Updated Phase 1 API surface requirements so asset detail explicitly requires JSON, Markdown, and CSV.
- Extended production smoke probes to check `/api/market/{assetKey}?format=csv`.
- Added unit coverage for asset research CSV, asset detail API CSV success and CSV 404, production smoke CSV coverage, and verifier regression action items.

## Changed Files

- `src/app/api/market/[assetId]/route.ts`
- `src/lib/ingestion/phase1Verification.ts`
- `src/lib/ingestion/productionSmoke.ts`
- `src/lib/reports/csv.ts`
- `tests/unit/marketApi.test.ts`
- `tests/unit/marketBrowser.test.ts`
- `tests/unit/phaseVerification.test.ts`
- `tests/unit/productionSmoke.test.ts`
- `docs/checkpoints/phase-3-asset-detail-csv-api-surface.md`

## Database Migrations

- None.

## Commands Run

```powershell
npm.cmd --silent test -- tests/unit/marketBrowser.test.ts tests/unit/marketApi.test.ts tests/unit/productionSmoke.test.ts tests/unit/phaseVerification.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
git diff --check
Select-String -Path 'src\app\api\market\[assetId]\route.ts','src\lib\reports\csv.ts','src\lib\ingestion\phase1Verification.ts','src\lib\ingestion\productionSmoke.ts','tests\unit\marketApi.test.ts','tests\unit\marketBrowser.test.ts','tests\unit\phaseVerification.test.ts','tests\unit\productionSmoke.test.ts' -Pattern 'api[_-]?key|password|token|DATABASE_URL=|CRON_SECRET=|REFRESH_URL=|POE2ARB|secret=' -CaseSensitive:$false
npm.cmd --silent run cli -- phase verify --include-unit-tests --format json --retry-count 0 --concurrency 2 --timeout-ms 10000
```

## Verification Result

- Targeted tests passed: 4 files, 73 tests.
- Typecheck passed.
- Lint passed.
- Full test suite passed: 32 files, 366 tests.
- Production build passed.
- Diff check passed; only existing LF-to-CRLF Git warnings were emitted.
- Sensitive scan found no secrets in changed files; matches were limited to the CSV redaction regex, config guidance text, and test assertions/environment-variable setup.
- Phase verifier remained `ok=false` with 26 passing checks, 1 warning, and 3 blocked checks.

## API Surface Result

The verifier now reports asset detail as required and detected with:

- `json`
- `markdown`
- `csv`

The asset detail CSV export includes:

- `summary` row for asset identity and current price metrics.
- `source_comparison` rows for per-source quote evidence.
- `source_spread` rows for Exalted, Divine, and Chaos source spreads.
- `quant_signal` rows for per-asset signal families and reasons.
- `daily_ohlc` rows for chart-ready daily bars.
- `volume_point` rows for volume proxy history.
- `related_strategy` rows for current scanner links.
- `raw_source_ref` rows for cached raw source samples.

## Known Risks

- The CSV export is report/API only and does not alter market ingestion, asset ranking, quant signal generation, strategy ranking, persistence, or execution rules.
- Vercel production remains externally disabled with no new deployment observed before this checkpoint.
- Phase 1 remote/local sync and protected cron readiness still require configured database URLs and production cron secrets.

## Next Checkpoint

- Continue Phase 3 market browser evidence by tightening asset-detail UI verification or adding export parity for remaining detail surfaces without requiring database writes or direct production deployment.
