# Checkpoint: phase-3-scanner-url-form

## Phase

Phase 3: Market browser and scanner usability.

## Objective

Make scanner filters not only URL-readable but also URL-writable from the UI, so adjusted strategy views can be submitted, shared, and retested.

## Completed Work

- Converted the scanner filter bar into a `GET` form targeting `/scanner`.
- Added field names for ROI, liquidity, risk, strategy type, source, and freshness controls.
- Preserved instant client-side filtering while adding an explicit URL-writing Apply action.
- Added Clear action that resets to `/scanner` while preserving Traditional Chinese locale when selected.
- Added localized Apply/Clear labels.
- Updated README to document that the scanner filter bar submits shareable scanner URLs.

## Changed Files

- `README.md`
- `src/components/StrategyTable.tsx`
- `src/lib/i18n.ts`

## Database Migrations

None.

## Commands Run

```bash
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test -- tests/unit/strategies.test.ts
npm.cmd test
npm.cmd run build
npm.cmd exec -- tsx - <route-handler-smoke>
npm.cmd run cli -- sources validate --format json
npm.cmd run cli -- data audit --remote --format json
git diff --check
```

Also ran a changed-file sensitive-word scan. No actual credential values were found.

## Verification Result

- `npm.cmd run lint`: passed.
- `npm.cmd run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm.cmd test -- tests/unit/strategies.test.ts`: passed, 8 tests.
- `npm.cmd test`: passed, 8 files and 48 tests.
- `npm.cmd run build`: passed and generated all current app/API routes.
- Local route handler smoke for `/api/strategies?type=quadrilateral&top=3&pool=220&minRoiPct=0&minLiquidityScore=0`: passed with status 200, `candidateCount = 159`, `filteredCount = 3`, and every returned strategy type equal to `quadrilateral`.
- `sources validate --format json`: passed. POE2Scout and poe2db returned ok; poe.ninja remained degraded with HTTP 400 validation errors; reference-only sources remained degraded/disabled as expected.
- `data audit --remote --format json`: passed and reported `remoteComparison.status = not_configured`.
- `git diff --check`: passed.

## Strategy Test Result

Existing scanner filter parsing and strategy family tests passed. This checkpoint changes UI form behavior and does not alter strategy ranking or math.

## UI / Browser Verification

`npm.cmd run build` passed. Production smoke should verify `/scanner?type=quadrilateral&minRoiPct=0&minLiquidityScore=0` still renders, and the response includes the scanner form controls after Vercel deployment.

## Known Risks

- Cloud Postgres remains unverified because `DATABASE_URL` is not configured.
- Scanner form submission includes default values in the URL. This is explicit and reproducible, but not yet minimal.
- Client-side filter changes still update the table immediately; URL changes occur when Apply is submitted.

## Next Checkpoint

Consider moving the scanner to a dedicated server-rendered page with result counts sourced directly from `/api/strategies`, or continue Phase 3 by adding richer market table URL controls.

## Commit Hash

Implementation commit: `19ea87add70579f39949e042cf9e14cb385f830d`

## Git Tag

`phase-3-scanner-url-form`
