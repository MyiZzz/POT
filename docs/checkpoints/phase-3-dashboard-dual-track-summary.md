# Checkpoint: phase-3-dashboard-dual-track-summary

## Phase

Phase 3: Market browser and historical charting.

Phase 4: Long-term quant signal engine.

## Objective

Make the first screen a more complete dual-track dashboard by surfacing cloud/local sync status and long-term quant signal summaries beside short-term strategy opportunities.

## Completed Work

- Extended `getDashboardData()` to include public ingestion status, quant signal report, and quant signal backtest replay.
- Added first-screen cloud/local sync status using the existing public ingestion status model.
- Added dashboard quant buckets for Watch, Accumulate Candidate, Avoid / Distribution Risk, and Experimental labels.
- Added dashboard quant replay KPIs for win rate and false-positive proxy.
- Added a quant replay equity chart to the dashboard.
- Added current trend/momentum, mean-reversion, and volume-expansion alert rows with links to market asset detail pages.
- Updated README dashboard documentation.
- Added unit coverage for dashboard signal alert selection and sync status summarization.

## Changed Files

- `README.md`
- `src/app/page.tsx`
- `src/lib/dashboard.ts`
- `tests/unit/dashboard.test.ts`

## Database Migrations

None.

This checkpoint reads existing local/Blob market state and public ingestion status. It does not add or modify Postgres schema.

## Commands Run

```bash
npm test -- tests/unit/dashboard.test.ts
npm run typecheck
npm run lint
npm test
npm run build
npm run cli -- data audit --remote --format json
npm run cli -- sources validate --format json
npm run cli -- quant scan --top 12 --format json
git diff --check
```

Also ran a changed-file sensitive-word scan including untracked files. No credential values were found.

## Verification Result

- `npm test -- tests/unit/dashboard.test.ts`: passed, 2 tests.
- `npm run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm run lint`: passed.
- `npm test`: passed, 8 files and 39 tests.
- `npm run build`: passed and generated all current app/API routes, including `/`, `/dashboard`, `/quant`, `/backtest`, `/sources`, `/market`, and `/scanner`.
- `data audit --remote --format json`: passed and reported `remoteComparison.status = not_configured` because `DATABASE_URL` is absent.
- `sources validate --format json`: passed; POE2Scout and poe2db returned ok, poe.ninja remained degraded with HTTP 400 validation errors, reference-only sources remained degraded/disabled as expected.
- `quant scan --top 12 --format json`: passed and returned all required quant signal families and labels.
- `git diff --check`: passed.

## Strategy Test Result

Existing short-term strategy, quant signal, quant backtest, market, refresh, source, dashboard, and database tests passed as part of the full suite.

## UI / Browser Verification

`npm run build` passed for the updated dashboard routes. Production Vercel smoke verification should be run after deploying this checkpoint.

## Known Risks

- Cloud Postgres remains unverified because `DATABASE_URL` is not configured.
- Dashboard sync status reports `not_configured` until Cloud Postgres/Neon credentials are available.
- Quant dashboard cards use cache-derived history until warehouse-backed league history is available.
- The first-screen dashboard now performs public ingestion status checks during render; this is acceptable for the current private console but may need caching once Cloud Postgres is enabled.

## Next Checkpoint

Once Cloud Postgres credentials are configured, verify dashboard sync status against the live warehouse. If credentials remain unavailable, continue improving the scanner and dashboard filters around the current local/Blob cache.

## Commit Hash

Implementation commit: `500e6320a7a393dfc2d103806748f78d85a4e386`

## Git Tag

`phase-3-dashboard-dual-track-summary`
