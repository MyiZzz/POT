# Checkpoint: phase-3-shareable-scanner-filters

## Phase

Phase 3: Market browser and scanner usability, with Phase 2 strategy API support.

## Objective

Make strategy scanner views reproducible through URL and API query parameters, so filtered short-term strategy lists can be shared, retested, and used by external clients.

## Completed Work

- Added shared scanner query parsing for `minRoiPct`, decimal `minRoi`, `minLiquidityScore`, `minLiquidity`, `risk`, `type`, `sourceId` / `source`, `freshness`, `top`, and `pool`.
- Updated `/api/strategies` to build a larger candidate pool, apply scanner filters, and return `filters`, `candidateCount`, and `filteredCount` metadata.
- Wired `/`, `/dashboard`, and `/scanner` scanner tables to initialize filters from URL query parameters.
- Added a stable key for the scanner table so query-param navigation remounts with the requested initial filters.
- Documented scanner URL/API filter parameters in `README.md`.
- Added unit coverage for scanner query parsing and bounded `top` / `pool` values.

## Changed Files

- `README.md`
- `src/app/api/strategies/route.ts`
- `src/app/page.tsx`
- `src/components/StrategyTable.tsx`
- `src/lib/strategies/strategyFilters.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

None.

## Commands Run

```bash
npm.cmd test -- tests/unit/strategies.test.ts
npm.cmd run typecheck
npm.cmd run cli -- scan --dry-run --top 5 --format json
npm.cmd exec -- tsx - <route-handler-smoke>
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run cli -- sources validate --format json
npm.cmd run cli -- data audit --remote --format json
git diff --check
```

Also ran a changed-file sensitive-word scan. No actual credential values were found.

## Verification Result

- `npm.cmd test -- tests/unit/strategies.test.ts`: passed, 8 tests.
- `npm.cmd run typecheck`: passed with `next typegen && tsc --noEmit`.
- `scan --dry-run --top 5 --format json`: passed and remained unchanged for CLI output shape.
- Local route handler smoke for `/api/strategies?type=quadrilateral&top=3&pool=220&minRoiPct=0&minLiquidityScore=0`: passed with status 200, `candidateCount = 159`, `filteredCount = 3`, and every returned strategy type equal to `quadrilateral`.
- `npm.cmd run lint`: passed after replacing effect-based filter resets with a keyed remount.
- `npm.cmd test`: passed, 8 files and 48 tests.
- `npm.cmd run build`: passed and generated all current app/API routes.
- `sources validate --format json`: passed. POE2Scout returned ok; poe.ninja remained degraded with HTTP 400 validation errors; poe2db returned a transient HTTP 503 and was reported degraded instead of failing the command; reference-only sources remained degraded/disabled as expected.
- `data audit --remote --format json`: passed and reported `remoteComparison.status = not_configured`.
- `git diff --check`: passed.

## Strategy Test Result

Strategy tests now cover scanner URL/API parameter parsing, including decimal ROI conversion, risk/type/source/freshness parsing, and bounded `top` / `pool` candidate limits.

## UI / Browser Verification

`npm.cmd run build` passed. Production smoke should verify `/scanner?type=quadrilateral&minRoiPct=0&minLiquidityScore=0` renders and `/api/strategies` returns filtered metadata after Vercel deployment.

## Known Risks

- Cloud Postgres remains unverified because `DATABASE_URL` is not configured.
- Scanner controls update client state after page load; URL parameters prefill the initial state, but changing controls in the browser does not yet rewrite the URL.
- poe2db returned HTTP 503 during this verification run. The app handled it as degraded source state, but source availability should be rechecked in later data-quality checkpoints.

## Next Checkpoint

Add URL-writing scanner controls or a dedicated scanner page with server-rendered filter forms, then continue toward richer market/strategy research workflows.

## Commit Hash

Implementation commit: `66165a5ed42be2af51ded9f55ebface7111a974e`

## Git Tag

`phase-3-shareable-scanner-filters`
