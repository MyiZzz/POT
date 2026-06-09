# Checkpoint: phase-3-scanner-filter-completion

## Phase

Phase 2: Short-term arbitrage engine upgrade.

Phase 3: Market browser and historical charting.

## Objective

Complete the scanner filter set required by `goal.md` by adding liquidity, source, and freshness filters alongside the existing ROI, risk, and strategy type filters.

## Completed Work

- Added a reusable `strategyFilters` helper for scanner filtering semantics.
- Added scanner filters for minimum liquidity score, source id, and freshness window.
- Preserved existing ROI, risk, and strategy type filters while moving logic into a tested pure helper.
- Displayed strategy source ids in the scanner table route metadata.
- Updated README scanner documentation.
- Added unit coverage for liquidity, source, and freshness filtering.

## Changed Files

- `README.md`
- `src/components/StrategyTable.tsx`
- `src/lib/strategies/strategyFilters.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

None.

This checkpoint is a scanner/UI and strategy-filtering increment. It does not change warehouse schema or persistence behavior.

## Commands Run

```bash
npm test -- tests/unit/strategies.test.ts
npm run typecheck
npm run lint
npm test
npm run build
npm run cli -- scan --dry-run --top 12 --format json
npm run cli -- data audit --remote --format json
npm run cli -- sources validate --format json
git diff --check
```

Also ran a changed-file sensitive-word scan including untracked files. No credential values were found.

## Verification Result

- `npm test -- tests/unit/strategies.test.ts`: passed, 6 tests.
- `npm run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm run lint`: passed.
- `npm test`: passed, 8 files and 40 tests.
- `npm run build`: passed and generated all current app/API routes, including `/`, `/dashboard`, `/scanner`, `/strategies/[id]`, `/market`, `/quant`, `/backtest`, and `/sources`.
- `scan --dry-run --top 12 --format json`: passed and returned short-term strategy candidates with source refs, liquidity scores, risk, strategy type, and freshness fields.
- `data audit --remote --format json`: passed and reported `remoteComparison.status = not_configured` because `DATABASE_URL` is absent.
- `sources validate --format json`: passed; POE2Scout and poe2db returned ok, poe.ninja remained degraded with HTTP 400 validation errors, reference-only sources remained degraded/disabled as expected.
- `git diff --check`: passed.

## Strategy Test Result

Existing strategy tests passed. The new test verifies scanner filtering by:

- minimum liquidity score,
- selected source id,
- selected freshness window.

## UI / Browser Verification

`npm run build` passed for the scanner and dashboard routes. Production Vercel smoke verification should be run after deploying this checkpoint.

## Known Risks

- Cloud Postgres remains unverified because `DATABASE_URL` is not configured.
- Freshness filtering uses strategy `generatedAt` age relative to the browser/runtime clock; this is suitable for current local/Blob cache data but should be revisited when live hourly ingestion is active.
- The scanner remains a client-filtered table; server-side query filters may be useful once strategy runs are loaded from Postgres.

## Next Checkpoint

Once Cloud Postgres credentials are configured, verify scanner filters against warehouse-backed strategy runs. If credentials remain unavailable, continue improving strategy detail drilldowns and scanner benchmark visibility using the current cache.

## Commit Hash

Implementation commit: `ac7ae81701a32101bb97a324c9ff9b40db293ca5`

## Git Tag

`phase-3-scanner-filter-completion`
