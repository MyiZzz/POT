# Checkpoint: phase-1-production-smoke-market-api

## Phase

Phase 1 verification support, with Phase 3 market API coverage.

## Objective

Make production smoke and `phase verify --production-url` prove that the deployed market browser API and per-asset research export still work, not only the ingestion, source, refresh, and cron endpoints.

## Completed Work

- Added `/api/market` to the production smoke endpoint contract.
- Added dynamic production smoke probes for the first returned market asset detail JSON endpoint.
- Added dynamic production smoke probes for the same asset's Markdown research export.
- Kept the smoke probe read-only; it does not send refresh credentials or mutate cache/database state.
- Added unit coverage for successful market asset smoke checks and for a malformed market response with no `assetKey`.

## Changed Files

- `docs/checkpoints/phase-1-production-smoke-market-api.md`
- `src/lib/ingestion/productionSmoke.ts`
- `tests/unit/productionSmoke.test.ts`

## Runtime Data Updated

No runtime market data was intentionally changed by this checkpoint.

## Database Migrations

None.

This checkpoint only expands production verification coverage.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/productionSmoke.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
git diff --check
git diff -- . | Select-String -Pattern 'postgres://|postgresql://|sk-[A-Za-z0-9]|xox[baprs]-|gh[pousr]_[A-Za-z0-9]|vercel_[A-Za-z0-9]|DATABASE_URL\\s*='
```

## Verification Result

- Targeted production smoke tests passed: 1 file, 5 tests.
- Full unit suite passed: 18 files, 177 tests.
- Typecheck passed.
- Lint passed.
- Production build passed.
- `git diff --check` passed.
- Diff secret scan returned no matches.

## Strategy Test Result

Existing strategy, benchmark, backtest, dashboard, database, refresh, source, production smoke, market, and quant tests passed as part of the full suite. This checkpoint does not change strategy ranking, graph search, route math, or execution recommendations.

## UI / Browser Verification

No browser UI changed. `npm.cmd --silent run build` verified the app and API route graph.

## Known Risks

- The new per-asset smoke probes depend on `/api/market` returning at least one asset.
- The market API still depends on the same production cache freshness as the rest of the app.
- This does not resolve external Phase 1 blockers: `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, production cache freshness, remote/local sync configuration, or hourly scheduler plan support.

## Next Checkpoint

Continue Phase 1 by reducing production cache freshness risk or wiring database-backed ingestion once warehouse credentials are available.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-production-smoke-market-api-prod`
