# Checkpoint: phase-2-source-disagreement-filters

## Phase

Phase 2: Short-Term Arbitrage Engine

## Objective

Add source-disagreement filters to the short-term scanner so source-quality risk can be constrained alongside ROI, liquidity, spread persistence, source, family, and freshness.

## Completed Work

- Added `maxSourceDisagreement` to strategy scan options.
- Added `maxSourceDisagreementPct` to scanner filter state.
- Added query/CLI parsing for decimal and percent forms:
  - `maxSourceDisagreement`
  - `maxSourceDisagreementPct`
  - `maxDisagreement`
  - `maxDisagreementPct`
- Applied source-disagreement thresholds inside 3:1 recipe, cross-source spread, and graph-route strategy generation.
- Applied source-disagreement thresholds in scanner post-filtering.
- Added `/api/strategies` support for `minSpreadPersistence` and `maxSourceDisagreement` candidate generation.
- Added scanner UI control for maximum source disagreement.
- Added source-disagreement filter state to scanner page refresh keys.
- Made the benchmark API use a wider research pool so family evidence is less likely to lose experimental routes when a single family dominates the top list.
- Added regression coverage for parameter parsing, threshold clamping, scanner filtering, API benchmark evidence shape, and fixture strategy filtering.

## Changed Files

- `src/lib/types.ts`
- `src/lib/strategies/strategyFilters.ts`
- `src/lib/strategies/triangularArbitrage.ts`
- `src/lib/strategies/crossCurrencyFlip.ts`
- `src/lib/strategies/recipe3to1.ts`
- `src/app/api/strategies/route.ts`
- `src/app/api/strategies/benchmark/route.ts`
- `src/app/scanner/page.tsx`
- `src/components/StrategyTable.tsx`
- `src/lib/i18n.ts`
- `src/cli/index.ts`
- `tests/unit/strategyFilters.test.ts`
- `tests/unit/strategies.test.ts`
- `docs/checkpoints/phase-2-source-disagreement-filters.md`

## Database Migrations

None.

## Commands Run

```bash
npm.cmd run typecheck
npm.cmd test -- tests/unit/strategyFilters.test.ts tests/unit/strategies.test.ts
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- scan --dry-run --top 5 --pool 50 --max-source-disagreement 0.1 --format json
npm.cmd --silent run cli -- scan --dry-run --top 5 --pool 50 --min-spread-persistence 0.5 --max-source-disagreement 0.2 --format json
git diff --check
git diff -- . ':!package-lock.json' | Select-String -Pattern 'DATABASE_URL|VERCEL_TOKEN|VERCEL_ORG_ID|VERCEL_PROJECT_ID|CRON_SECRET|SECRET|PASSWORD|TOKEN|postgres://|postgresql://' -CaseSensitive:$false
git ls-files .env.local .env .vercel node_modules .next
```

## Verification Result

- Typecheck passed with `next typegen && tsc --noEmit`.
- Focused strategy/filter suites passed: 2 files, 34 tests.
- Lint passed with `eslint . --max-warnings=0`.
- Full test suite passed: 33 files, 400 tests.
- Production build passed and generated all current app and API routes.
- CLI scan with `--max-source-disagreement 0.1` returned 4 strategies; maximum returned source disagreement was `0`.
- CLI scan with `--min-spread-persistence 0.5 --max-source-disagreement 0.2` returned 3 strategies; minimum returned spread persistence was `0.5714`, maximum returned source disagreement was `0.1854`.
- `git diff --check` passed.
- Secret keyword scan over the diff returned no matches.
- `.env.local`, `.env`, `.vercel`, `node_modules`, and `.next` are not tracked by git.

## Strategy Test Result

- Scanner filters now parse and clamp maximum source disagreement thresholds.
- Scanner filtering rejects candidates above the configured source-disagreement threshold.
- Strategy generators apply source-disagreement thresholds before returning recipe, cross-source, and graph-route candidates.
- Existing fixture benchmark tests still cover graph-route capital-aware sizing evidence.
- API benchmark evidence tests no longer assume the current live cache always has graph-route candidates at the selected ROI/liquidity thresholds.

## UI/Browser Verification

- Production build verified scanner and strategy routes compile with the new maximum-disagreement filter control.
- No live browser screenshot was run in this checkpoint because the change is a compact scanner form control covered by typechecking, unit tests, and production build output.

## Known Risks

- Source disagreement remains a proxy based on currently available source data; it still requires manual quote validation before a route is treated as executable.
- A very strict `maxSourceDisagreement` can hide cross-source spread opportunities, which are often high-disagreement by design.
- Production deployment remains blocked by missing GitHub/Vercel deploy secrets: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID`.
- Runtime production status still depends on a configured production origin through `POT_PRODUCTION_URL` or `REFRESH_URL`.

## Next Checkpoint

Continue Phase 2 scanner/detail UX for strategy risk evidence, or return to Phase 1 deployment readiness once Vercel deploy secrets are configured.

## Commit Hash

Code checkpoint commit: `60479077e33f2c149cf162c60f0b76baac987739`

## Git Tag

`phase-2-source-disagreement-filters`
