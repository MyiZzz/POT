# Checkpoint: phase-1-cache-only-hourly-fallback

## Phase

Phase 1: production refresh scheduling and cache freshness.

## Objective

Keep the production UI cache fresh through the hourly GitHub Actions fallback even before the authoritative Postgres warehouse is configured, while preserving explicit `persist=required` evidence for the final Phase 1 database path.

## Completed Work

- Added explicit `persist=disabled` handling to the protected cron refresh route.
- Updated the GitHub Actions hourly fallback to refresh the production file/Blob cache first with `persist=disabled`.
- Kept a second `persist=required` workflow probe for warehouse evidence.
- Added `REQUIRE_POSTGRES_REFRESH` as an opt-in GitHub repository variable that makes the workflow fail when required Postgres persistence is expected but unavailable.
- Updated cron readiness metadata to describe the fallback as cache-only by default instead of required-persistence by default.
- Updated deployment docs and `.env.example`.
- Added route and workflow tests for the cache-only refresh contract.

## Changed Files

- `.env.example`
- `.github/workflows/refresh-market-cache.yml`
- `docs/checkpoints/phase-1-cache-only-hourly-fallback.md`
- `docs/deployment.md`
- `src/app/api/cron/refresh/route.ts`
- `src/lib/ingestion/status.ts`
- `tests/unit/dashboard.test.ts`
- `tests/unit/ingestionApi.test.ts`
- `tests/unit/ingestionStatus.test.ts`
- `tests/unit/refresh.test.ts`
- `tests/unit/refreshRoutes.test.ts`
- `tests/unit/vercelConfig.test.ts`

## Runtime Data Updated

No runtime market data was intentionally changed by this checkpoint.

## Database Migrations

None.

This checkpoint does not write Postgres rows. It preserves `persist=required` as the strict warehouse verification mode.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/refreshRoutes.test.ts tests/unit/refresh.test.ts tests/unit/vercelConfig.test.ts tests/unit/ingestionStatus.test.ts tests/unit/ingestionApi.test.ts tests/unit/dashboard.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
git diff --check
git diff -- . | Select-String -Pattern 'postgres://|postgresql://|sk-[A-Za-z0-9]|xox[baprs]-|gh[pousr]_[A-Za-z0-9]|vercel_[A-Za-z0-9]|DATABASE_URL\\s*='
```

## Verification Result

- Targeted refresh/status/workflow tests passed: 6 files, 30 tests.
- Full unit suite passed: 18 files, 178 tests.
- Typecheck passed.
- Lint passed.
- Production build passed.
- `git diff --check` passed.
- Diff secret scan only matched placeholder/template key names; no credential URLs or tokens were introduced.

## Strategy Test Result

Existing strategy, benchmark, backtest, dashboard, database, refresh, source, production smoke, market, and quant tests passed as part of the full suite. This checkpoint does not change strategy ranking, graph search, route math, or execution recommendations.

## UI / Browser Verification

No browser UI changed. `npm.cmd --silent run build` verified the app and API route graph.

## Known Risks

- Cache-only hourly fallback is a freshness mitigation, not the final Phase 1 authoritative warehouse path.
- Phase 1 still requires `DATABASE_URL`, remote/local sync configuration, migrations, and the hourly Vercel Cron plan or continued GitHub Actions fallback.
- `REQUIRE_POSTGRES_REFRESH=true` should only be enabled after the production database URL and migrations are ready.

## Next Checkpoint

Deploy this fallback, run the protected production cron route with `persist=disabled`, then verify production cache freshness and `persist=required` still fails clearly until `DATABASE_URL` is configured.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-cache-only-hourly-fallback-prod`
