# Checkpoint: phase-2-strategy-execution-economics

## Phase

Phase 2: Short-term arbitrage engine upgrade, with Phase 3 strategy detail UI support.

## Objective

Make short-term strategy output and strategy detail pages expose execution economics required by `goal.md`: capacity floor, recommended size, rounding loss, final profit context, and abort conditions.

## Completed Work

- Added `volumeMinEx` and `roundingLossEx` to the shared `Strategy` model.
- Populated the new fields for 3:1 recipe, cross-source spread, triangle, quadrilateral, and multi-hop strategies.
- Added capacity, max size, and rounding-loss columns to strategy Markdown and CSV exports.
- Added execution economics KPIs to strategy detail pages: capital, gross profit, expected T+1h ROI, capacity floor, suggested size, and rounding loss.
- Added abort-condition rendering to strategy detail pages.
- Added dashboard fallback protection so legacy cached strategy objects without execution economics are ignored in favor of a fresh dry-run scan.
- Added unit coverage for strategy execution economics and legacy cache detection.

## Changed Files

- `src/components/StrategyDetail.tsx`
- `src/lib/dashboard.ts`
- `src/lib/i18n.ts`
- `src/lib/reports/csv.ts`
- `src/lib/reports/markdown.ts`
- `src/lib/strategies/crossCurrencyFlip.ts`
- `src/lib/strategies/recipe3to1.ts`
- `src/lib/strategies/triangularArbitrage.ts`
- `src/lib/types.ts`
- `tests/unit/dashboard.test.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

None. The strategy warehouse stores the full strategy payload as JSON, so the new fields flow through existing persistence without schema changes.

## Commands Run

```bash
npm.cmd test -- tests/unit/strategies.test.ts
npm.cmd run typecheck
npm.cmd run cli -- scan --dry-run --top 5 --format markdown
npm.cmd run cli -- scan --dry-run --top 5 --format csv
npm.cmd test -- tests/unit/dashboard.test.ts tests/unit/strategies.test.ts
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run cli -- scan --dry-run --top 5 --format json
npm.cmd run cli -- data audit --remote --format json
npm.cmd run cli -- sources validate --format json
git diff --check
```

Also ran a changed-file sensitive-word scan. No actual credential values were found.

## Verification Result

- `npm.cmd test -- tests/unit/strategies.test.ts`: passed, 7 tests.
- `npm.cmd run typecheck`: passed with `next typegen && tsc --noEmit`.
- `scan --dry-run --top 5 --format markdown`: passed and showed `volume_min`, `max_size`, and `rounding_loss` columns.
- `scan --dry-run --top 5 --format csv`: passed and showed `volume_min_ex`, `max_recommended_size_ex`, and `rounding_loss_ex` columns.
- `npm.cmd test -- tests/unit/dashboard.test.ts tests/unit/strategies.test.ts`: passed, 10 tests.
- `npm.cmd run lint`: passed.
- `npm.cmd test`: passed, 8 files and 47 tests.
- `npm.cmd run build`: passed and generated all current app/API routes.
- `scan --dry-run --top 5 --format json`: passed and returned strategy JSON with `volumeMinEx`, `maxRecommendedSizeEx`, `roundingLossEx`, and `rejectConditions`.
- `data audit --remote --format json`: first parallel run hit a transient `fetch failed`; a direct retry passed and reported `remoteComparison.status = not_configured`.
- `sources validate --format json`: passed; POE2Scout and poe2db returned ok, poe.ninja remained degraded with HTTP 400 validation errors, reference-only sources remained degraded/disabled as expected.
- `git diff --check`: passed.

## Strategy Test Result

Strategy tests now assert every generated strategy has finite positive capacity floor, finite non-negative rounding loss, and abort conditions. Dashboard tests assert legacy cached strategies missing execution economics are detected and bypassed.

## UI / Browser Verification

`npm.cmd run build` passed. Strategy detail pages now render the new execution economics KPI row and abort-condition list. Production smoke verification should confirm deployed strategy detail pages return 200 and contain the new labels.

## Known Risks

- Cloud Postgres remains unverified because `DATABASE_URL` is not configured.
- `roundingLossEx` is conservative. Graph and 3:1 routes report zero until source data exposes more precise dust mechanics; cross-source routes report the value implied by integer size rounding.
- Live visual overlap was not checked with a browser screenshot in this checkpoint; production HTTP smoke should verify the page renders after deployment.

## Next Checkpoint

Continue improving strategy route consistency by adding richer per-step expected input/output fields or by making scanner filters shareable through URL/API parameters.

## Commit Hash

Implementation commit: `ef18e480b1aefcb0134a52592337c1f2a8b5ad33`

## Git Tag

`phase-2-strategy-execution-economics`
