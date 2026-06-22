# Checkpoint: phase-2-source-disagreement-evidence

## Phase

Phase 2: Short-Term Arbitrage Engine

## Objective

Replace fixed graph-route source disagreement assumptions with route-level source-quality evidence and export that evidence through strategy and benchmark reports.

## Completed Work

- Added `sourceDisagreement` to every strategy candidate.
- Preserved cross-source spread disagreement from observed price spread.
- Preserved 3:1 recipe disagreement from input/output source snapshot spread.
- Added graph-route disagreement derived from minimum route-edge confidence plus a multi-source penalty.
- Fed graph-route disagreement into wear and next-hour prediction scoring instead of fixed constants.
- Added graph-route playbook and risk reasons for the disagreement proxy.
- Added strategy CSV, strategy detail CSV, manual arbitrage CSV, Markdown, and benchmark CSV/Markdown evidence fields.
- Added benchmark family average source disagreement and profile text.
- Added regression coverage for strategy objects, graph-route wear, Markdown, CSV, API, and benchmark evidence.

## Changed Files

- `src/lib/types.ts`
- `src/lib/strategies/triangularArbitrage.ts`
- `src/lib/strategies/crossCurrencyFlip.ts`
- `src/lib/strategies/recipe3to1.ts`
- `src/lib/strategies/benchmarks.ts`
- `src/lib/reports/csv.ts`
- `src/lib/reports/benchmarkCsv.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/strategies.test.ts`
- `tests/unit/strategyFilters.test.ts`
- `docs/checkpoints/phase-2-source-disagreement-evidence.md`

## Database Migrations

None.

## Commands Run

```bash
npm.cmd test -- tests/unit/strategies.test.ts tests/unit/strategyFilters.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

## Verification Result

- Focused strategy/filter suites passed: 2 files, 32 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `eslint . --max-warnings=0`.
- Full test suite passed: 33 files, 397 tests.
- Production build passed and generated all current app and API routes.

## Strategy Test Result

- Graph-route strategies now expose a finite positive `sourceDisagreement` proxy.
- Graph-route wear charges `sourceDisagreementWearEx` from the route-level proxy.
- Graph-route playbooks and risk reasons explain the source-quality penalty.
- Strategy Markdown and CSV exports include `source_disagreement`.
- Benchmark Markdown and CSV exports include average source disagreement and profile evidence.

## UI/Browser Verification

Not applicable. No UI layout or route rendering code changed. Existing scanner/detail/benchmark APIs receive the additional evidence through existing strategy and report payloads.

## Known Risks

- The graph-route disagreement proxy is conservative evidence from source count and edge confidence, not a direct cross-source price-spread measurement for every route leg.
- Source disagreement still needs live manual quote verification before any route is considered executable.
- This checkpoint does not resolve the external Vercel blockers: missing GitHub deploy secrets and project live state.

## Next Checkpoint

Continue Phase 2 with explicit spread-persistence filters or move to Phase 3 scanner detail UX once deployment secrets are configured.

## Commit Hash

Code checkpoint commit: `514096ec4a0d07148ce6690adf4093b0a0e9796f`

## Git Tag

`phase-2-source-disagreement-evidence`
