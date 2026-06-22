# Checkpoint: phase-2-capital-aware-route-sizing

## Phase

Phase 2: Short-Term Arbitrage Engine

## Objective

Make graph route strategies evaluate multiple capital sizes inside the recommended route capacity instead of relying on a single fixed target size.

## Completed Work

- Added capital-size candidate evaluation for graph route strategies.
- Evaluated each feasible candidate with integer execution, wear, rounding loss, net profit, and net ROI.
- Selected the candidate with the best net ROI, using net profit as the tie-breaker.
- Added strategy evidence fields for evaluated size count, selected size, and sampled net ROI range.
- Added capital sizing evidence to manual playbooks, risk reasons, Markdown reports, scanner CSV, strategy detail CSV, and manual arbitrage report CSV.
- Added regression coverage for strategy object sizing fields plus Markdown and CSV export headers.

## Changed Files

- `src/lib/types.ts`
- `src/lib/strategies/triangularArbitrage.ts`
- `src/lib/reports/csv.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/strategies.test.ts`
- `docs/checkpoints/phase-2-capital-aware-route-sizing.md`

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

- Graph strategies now prove a positive `routeEvaluatedSizeCount`.
- Graph strategies now prove `routeSelectedSizeEx` matches the selected `capitalRequiredEx`.
- Graph strategies now prove selected net ROI falls inside the sampled route sizing net ROI range.
- Strategy Markdown and CSV outputs now expose route size count, selected size, and sampled net ROI range.

## UI/Browser Verification

Not applicable. No UI route changed. Existing scanner/API/Markdown/CSV outputs receive the additional evidence through existing strategy fields.

## Known Risks

- Candidate sizing is still bounded by fixture/source snapshot liquidity and does not prove live fill availability.
- This checkpoint does not resolve the external Vercel blockers: missing GitHub deploy secrets and project live state.

## Next Checkpoint

Continue Phase 2 by adding a clearer route-sizing benchmark summary, or resume deployment verification after GitHub/Vercel secrets are configured.

## Commit Hash

Code checkpoint commit: `5f8652dfdf6f2059eb616c639ab07c7f37f816ce`

## Git Tag

`phase-2-capital-aware-route-sizing`
