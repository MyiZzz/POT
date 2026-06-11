# Checkpoint: phase-3-asset-research-markdown-api

## Phase

Phase 3: Market browser, asset detail research, and shareable reporting.

## Objective

Make individual asset research portable from the API by adding a Markdown export that preserves source comparison, source spread, quant signal, OHLC, strategy, and raw-source evidence from the asset detail payload.

## Completed Work

- Added `assetResearchMarkdown` for compact asset-level research reports.
- Extended `/api/market/[assetId]` to keep JSON as the default response and return a Markdown attachment for `format=markdown` or `format=md`.
- Added stable per-asset Markdown filenames such as `storm-rune-research.md`.
- Kept Ex, Divine, and Chaos values labeled with their own units in exported Markdown.
- Added API coverage for default JSON, Markdown export headers/body, and missing-asset JSON 404 behavior.
- Added formatter coverage for source comparison, quant signal, raw source reference, and manual-boundary sections.

## Changed Files

- `docs/checkpoints/phase-3-asset-research-markdown-api.md`
- `src/app/api/market/[assetId]/route.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/marketApi.test.ts`
- `tests/unit/marketBrowser.test.ts`

## Runtime Data Updated

No runtime market data was intentionally changed by this checkpoint.

## Database Migrations

None.

This checkpoint only adds an export surface over existing asset research data.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/marketBrowser.test.ts tests/unit/marketApi.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
git diff --check
git diff -- . | Select-String -Pattern 'postgres://|postgresql://|sk-[A-Za-z0-9]|xox[baprs]-|gh[pousr]_[A-Za-z0-9]|vercel_[A-Za-z0-9]|DATABASE_URL\\s*='
```

## Verification Result

- Targeted market browser/API tests passed: 2 files, 14 tests.
- Full unit suite passed: 18 files, 176 tests.
- Typecheck passed.
- Lint passed.
- Production build passed.
- `git diff --check` passed.
- Diff secret scan returned no matches.

## Strategy Test Result

Existing strategy, benchmark, backtest, dashboard, database, refresh, source, production smoke, and quant tests passed as part of the full suite. This checkpoint does not change strategy ranking, graph search, route math, or execution recommendations.

## UI / Browser Verification

No browser UI changed. `npm.cmd --silent run build` verified the app and API route graph.

## Known Risks

- The Markdown export depends on the same cache and source freshness as `/api/market/[assetId]`.
- This does not resolve external Phase 1 blockers: `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, production cache freshness, remote/local sync configuration, or hourly scheduler plan support.
- The report is research-only and does not execute trades, clicks, orders, or game input.

## Next Checkpoint

Continue Phase 3 by adding a first-class UI download action for asset research, or continue Phase 1 by reducing production cache freshness risk once warehouse credentials are available.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-3-asset-research-markdown-api-prod-v2`
