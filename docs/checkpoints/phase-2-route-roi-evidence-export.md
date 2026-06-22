# Checkpoint: phase-2-route-roi-evidence-export

## Phase

Phase 2: Short-Term Arbitrage Engine

## Objective

Expose ideal route ROI, realized integer route ROI, and rounding ROI drag as first-class strategy evidence in API, CSV, and Markdown outputs.

## Completed Work

- Added optional strategy fields for `routeIdealGrossRoi`, `routeRealizedGrossRoi`, and `routeRoundingRoiDrag`.
- Populated those fields for graph route strategies from the integer execution plan and ideal route product.
- Added the route ROI evidence fields to scanner CSV, strategy detail CSV, and manual arbitrage report CSV.
- Added route ROI evidence to scanner Markdown and strategy detail Markdown.
- Added regression coverage for strategy object fields plus Markdown and CSV export headers.

## Changed Files

- `src/lib/types.ts`
- `src/lib/strategies/triangularArbitrage.ts`
- `src/lib/reports/csv.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/strategies.test.ts`
- `docs/checkpoints/phase-2-route-roi-evidence-export.md`

## Database Migrations

None.

## Commands Run

```bash
npm.cmd test -- tests/unit/strategies.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

## Verification Result

- Focused strategy suite passed: 1 file, 25 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `eslint . --max-warnings=0`.
- Full test suite passed: 33 files, 397 tests.
- Production build passed and generated all current app and API routes.

## Strategy Test Result

- Graph strategy objects now prove `routeRealizedGrossRoi` matches `grossRoi`.
- Graph strategy objects now prove `routeRoundingRoiDrag` equals ideal route ROI minus realized integer route ROI.
- Strategy Markdown and CSV outputs now expose route ideal gross ROI, route realized gross ROI, and route rounding ROI drag.

## UI/Browser Verification

Not applicable. No UI route changed. Existing API/Markdown/CSV strategy outputs now carry the additional fields.

## Known Risks

- Route ROI evidence remains snapshot-derived and requires manual visible quote verification before any execution.
- This checkpoint does not resolve the external Vercel blockers: missing GitHub deploy secrets and project live state.

## Next Checkpoint

Continue Phase 2 by adding clearer graph route size search/benchmark evidence, or resume deployment verification after GitHub/Vercel secrets are configured.

## Commit Hash

Code checkpoint commit: `19addfc5f96bc60f708b352fb714d31dce9f056d`

## Git Tag

`phase-2-route-roi-evidence-export`
