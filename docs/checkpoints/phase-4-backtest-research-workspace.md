# Checkpoint: phase-4-backtest-research-workspace

## Phase

Phase 3: Market browser and historical charting.

Phase 4: Long-term quant signal engine.

## Objective

Upgrade `/backtest` from a short-term replay-only page into a research workspace that also exposes long-term quant signal replay behavior.

## Completed Work

- Added long-term quant signal replay to `/backtest` alongside the existing short-term strategy backtest.
- Added quant replay KPIs for win rate, average return, median return, drawdown, turnover, and false-positive proxy.
- Added quant equity curve rendering using the existing chart component.
- Added family-level and label-level quant outcome tables.
- Added by-category quant replay table with `?category=<category>` drilldown links.
- Added recent evaluated quant trade rows with asset links back into `/market/[assetId]`.
- Documented the upgraded `/backtest` page in README.
- Added unit coverage for quant backtest category filtering.

## Changed Files

- `README.md`
- `src/app/backtest/page.tsx`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

None.

This checkpoint reads the existing local/Blob market state and does not change warehouse schema or persistence behavior.

## Commands Run

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm test -- tests/unit/quantSignals.test.ts
npm run cli -- data audit --remote --format json
npm run cli -- sources validate --format json
npm run cli -- quant backtest --top 8 --format json
git diff --check
```

Also ran a changed-file sensitive-word scan. No credential values were found.

## Verification Result

- `npm test -- tests/unit/quantSignals.test.ts`: passed, 9 tests.
- `npm run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm run lint`: passed.
- `npm test`: passed, 7 files and 37 tests.
- `npm run build`: passed and generated all current app/API routes, including `/backtest` and `/api/quant/backtest`.
- `data audit --remote --format json`: passed and reported `remoteComparison.status = not_configured` because `DATABASE_URL` is absent.
- `sources validate --format json`: passed; POE2Scout and poe2db returned ok, poe.ninja remained degraded with HTTP 400 validation errors, reference-only sources remained degraded/disabled as expected.
- `quant backtest --top 8 --format json`: passed and returned 56 evaluated signals across 7 windows with a 0.6786 win rate.
- `git diff --check`: passed.

## Strategy Test Result

Existing short-term strategy, quant signal, quant backtest, market, refresh, source, and database tests passed as part of the full suite.

The new quant test verifies category drilldowns only return trades for the selected category and keep `byCategory` scoped to that category.

## UI / Browser Verification

`npm run build` passed for `/backtest`, `/quant`, `/market`, `/sources`, `/scanner`, and current API routes. Production Vercel smoke verification should be run after deploying this checkpoint.

## Known Risks

- Cloud Postgres remains unverified because `DATABASE_URL` is not configured.
- The `/backtest` quant replay still uses cache-derived history until live `quant_signal_runs` and `backtest_runs` are available from Postgres.
- Category drilldowns are link-based query filters; richer controls for horizon and top count remain future work.
- The page uses dense tables with horizontal overflow for smaller screens, matching the current console style.

## Next Checkpoint

Add live warehouse-backed backtest history once Cloud Postgres credentials are configured, or add richer horizon/category controls for the `/backtest` research workspace if credentials remain unavailable.

## Commit Hash

Implementation commit: `ada78d379376691557a173864561d5724fe51c2b`

## Git Tag

`phase-4-backtest-research-workspace`
