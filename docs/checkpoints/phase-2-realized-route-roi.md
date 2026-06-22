# Checkpoint: phase-2-realized-route-roi

## Phase

Phase 2: Short-Term Arbitrage Engine

## Objective

Make graph strategy economics use the realized integer route output instead of overstating ROI from the ideal exchange-rate product.

## Completed Work

- Changed graph strategies to calculate gross ROI from `buildRouteExecutionPlan` realized integer output.
- Kept ideal route product as a prefilter and exposed ideal-vs-realized ROI reduction as a risk reason when rounding lowers ROI.
- Evaluated graph routes at the existing max recommended size basis of 5% of route capacity, capped at 100 Ex.
- Ensured `maxRecommendedSizeEx` is never below the actual integer route starting capital.
- Updated strategy tests to prove gross ROI matches first-step input versus final-step integer output.
- Updated benchmark expectations for the new fixture evidence: quadrilateral now has 2/2 persistence windows while still failing promotion gates.

## Changed Files

- `src/lib/strategies/triangularArbitrage.ts`
- `tests/unit/strategies.test.ts`
- `docs/checkpoints/phase-2-realized-route-roi.md`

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

- Graph strategy `grossRoi` now matches realized integer route output from the playbook steps.
- Graph strategy `maxRecommendedSizeEx` is verified to be at least the actual integer starting capital.
- Benchmark evidence still keeps quadrilateral experimental: it is persistent in fixture backtest evidence but rejected by promotion gates.

## UI/Browser Verification

Not applicable. No UI route changed. Existing scanner/API/markdown surfaces receive the updated strategy economics through existing strategy fields.

## Known Risks

- Realized ROI is still based on source snapshot exchange rates; live manual quote verification remains required before execution.
- This checkpoint does not resolve the external Vercel blockers: missing GitHub deploy secrets and project live state.

## Next Checkpoint

Continue Phase 2 by adding clearer gross-vs-realized ROI reporting to strategy detail/export surfaces, or resume deployment verification after GitHub/Vercel secrets are configured.

## Commit Hash

Code checkpoint commit: `482b19192280732f6915a5b76a4060e737d8cfb4`

## Git Tag

`phase-2-realized-route-roi`
