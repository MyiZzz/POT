# Checkpoint: phase-4-quant-export-drilldowns

## Phase

Phase 4: Long-term quant signal engine.

## Objective

Add export and backtest drilldown paths to the filtered `/quant` workspace so the current research slice can be reviewed outside the browser table.

## Completed Work

- Added `format=json|csv|markdown` support to `/api/quant`.
- Added `format=json|csv|markdown` support to `/api/quant/backtest`.
- Reused the existing quant CSV and Markdown report renderers for API exports.
- Added content type and attachment filename headers for CSV and Markdown exports.
- Added Signals CSV, Backtest CSV, and Open backtest links to the `/quant` research filter panel.
- Preserved active label, family, category, and top filters in export and backtest links.
- Added family filter support to `/backtest` so filtered `/quant` drilldowns keep the selected signal family during replay review.
- Added a compact `panelActions` layout so export links wrap cleanly in dense panel headers.
- Added unit coverage for filtered CSV/Markdown quant API exports and filtered CSV/Markdown quant backtest API exports.

## Changed Files

- `docs/checkpoints/phase-4-quant-export-drilldowns.md`
- `src/app/api/quant/backtest/route.ts`
- `src/app/api/quant/route.ts`
- `src/app/backtest/page.tsx`
- `src/app/globals.css`
- `src/app/quant/page.tsx`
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

- Targeted quant tests passed: 1 file, 21 tests.
- Full unit suite passed: 16 files, 167 tests.
- Typecheck passed.
- Lint passed.
- Production build passed and generated all current app/API routes, including `/quant`, `/backtest`, `/api/quant`, and `/api/quant/backtest`.
- `git diff --check` passed.
- Secret scan found only documented environment variable names and placeholders.

## Strategy Test Result

Existing short-term strategy, market, refresh, source, dashboard, database, and quant tests passed as part of the full suite. This checkpoint does not change short-term strategy ranking or trade execution math.

## UI / Browser Verification

Local production server verification used `POE2ARB_STORAGE=file` to avoid local `.env.local` Blob cache latency during smoke checks.

HTTP verification result:

```text
SMOKE_OK page=http://127.0.0.1:3027/quant?family=trend_momentum&label=watch page_status=200 signals_csv=200 backtest_csv=200
```

The smoke check covered the filtered `/quant` page, the filtered signals CSV export, and the filtered quant backtest CSV export in production mode.

## Known Risks

- Quant exports still operate on cache-derived history until Postgres-backed `quant_signal_runs` and `backtest_runs` are available.
- Export links are GET endpoints intended for reviewed research slices, not authenticated data-room sharing.
- API export filenames are generic; downstream users should rename downloaded files if they need filter-specific filenames.
- Phase 1 production readiness remains blocked by external requirements: `DATABASE_URL`, remote/local sync configuration, and hourly Vercel cron plan support.

## Next Checkpoint

Continue Phase 4 with persisted quant signal run history once Cloud Postgres credentials are configured, or improve filtered `/backtest` drilldowns with horizon/top controls while credentials remain unavailable.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-4-quant-export-drilldowns-prod`
