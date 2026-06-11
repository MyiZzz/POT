# Checkpoint: phase-4-quant-research-filters

## Phase

Phase 4: Long-term quant signal engine.

## Objective

Add research-grade filters to the `/quant` workspace so long-term signals can be inspected by label, signal family, and category without leaving the quant page.

## Completed Work

- Added a shared quant view helper for URL filter parsing, family alias parsing, report filtering, label URL params, filter summaries, and category counts.
- Added `/quant` filter chips for label, family, and category.
- Preserved active filters in drilldown links and added clear links for filtered views.
- Updated `/quant` signal tables and headline counts to reflect the active filter state.
- Updated quant signal replay on `/quant` to follow active label, family, and category filters.
- Extended quant backtesting with `family` filtering while preserving the requested top count per selected family.
- Added `family` support to `/api/quant/backtest`.
- Updated `/api/quant` to support the same label, family, category, and top filter semantics as the page.
- Added unit coverage for filter parsing, report filtering, family-filtered backtests, and the quant API drilldowns.

## Changed Files

- `docs/checkpoints/phase-4-quant-research-filters.md`
- `src/app/api/quant/backtest/route.ts`
- `src/app/api/quant/route.ts`
- `src/app/quant/page.tsx`
- `src/lib/quant/backtest.ts`
- `src/lib/quant/view.ts`
- `tests/unit/quantSignals.test.ts`

## Runtime Data Updated

No runtime market data was intentionally changed by this checkpoint.

## Database Migrations

None.

This checkpoint reads the existing local/Blob market state and does not change warehouse schema or persistence behavior.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/quantSignals.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
git diff --check
git grep -n -I -E "(DATABASE_URL|POSTGRES_|VERCEL_TOKEN|xox[baprs]-|sk-[A-Za-z0-9_-]{20,}|BEGIN (RSA|OPENSSH|EC|DSA) PRIVATE KEY)" -- ':!node_modules' ':!.next' ':!coverage' ':!docs/checkpoints'
```

## Verification Result

- Targeted quant tests passed: 1 file, 19 tests.
- Full unit suite passed: 16 files, 165 tests.
- Typecheck passed.
- Lint passed.
- Production build passed and generated all current app/API routes, including `/quant`, `/api/quant`, and `/api/quant/backtest`.
- `git diff --check` passed.
- Secret scan found only documented environment variable names and placeholders.

## Strategy Test Result

Existing short-term strategy, market, refresh, source, dashboard, database, and quant tests passed as part of the full suite. This checkpoint does not change short-term strategy ranking or trade execution math.

## UI / Browser Verification

Local production server verification used `POE2ARB_STORAGE=file` to avoid local `.env.local` Blob cache latency during smoke checks.

HTTP verification result:

```text
SMOKE_OK url=http://127.0.0.1:3026/quant?family=trend_momentum&label=watch status=200 seconds=14.79 checked=Research filters|trend_momentum|Watch|All labels|All families
```

The smoke check covered the filtered `/quant` page and confirmed the new research filter UI renders in production mode.

## Known Risks

- Quant filters still operate on cache-derived history until Postgres-backed `quant_signal_runs` and `backtest_runs` are available.
- Family-filtered backtests expand the source candidate pool before filtering, but they still depend on the current explainable signal formulas and available cache history.
- Category filter chips show the top 12 categories by currently filterable signal count.
- Phase 1 production readiness remains blocked by external requirements: `DATABASE_URL`, remote/local sync configuration, and hourly Vercel cron plan support.

## Next Checkpoint

Continue Phase 4 by adding persisted quant signal run history once Cloud Postgres credentials are configured, or add export/drilldown links from the filtered quant workspace into CSV/backtest routes while credentials remain unavailable.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-4-quant-research-filters-prod`
