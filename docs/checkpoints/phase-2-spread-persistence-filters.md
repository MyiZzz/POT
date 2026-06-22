# Checkpoint: phase-2-spread-persistence-filters

## Phase

Phase 2: Short-Term Arbitrage Engine

## Objective

Make spread persistence a first-class strategy signal, scanner filter, and reportable benchmark evidence instead of leaving it only inside prediction scoring.

## Completed Work

- Added `spreadPersistence` to every strategy candidate.
- Added `minSpreadPersistence` to strategy scan options.
- Added graph-route spread persistence derived from route-edge confidence, source disagreement, and route length instead of a fixed prediction constant.
- Preserved snapshot-derived spread persistence for 3:1 recipe and cross-source spread candidates.
- Added spread-persistence risk reasons and manual playbook abort guidance.
- Added scanner/API/CLI filters for minimum spread persistence through percent and decimal query/CLI parameters.
- Added scanner UI filter control and strategy/detail display for spread persistence.
- Added family comparison and benchmark average spread persistence plus profile text.
- Exported spread persistence through strategy Markdown, strategy CSV, detail CSV, manual arbitrage CSV, benchmark Markdown, and benchmark CSV.
- Updated cached-strategy validation so legacy latest-strategy payloads without spread persistence are rescanned.
- Added regression coverage for filter parsing, strategy payloads, reports, APIs, benchmarks, and dashboard cache compatibility.

## Changed Files

- `src/lib/types.ts`
- `src/lib/strategies/triangularArbitrage.ts`
- `src/lib/strategies/crossCurrencyFlip.ts`
- `src/lib/strategies/recipe3to1.ts`
- `src/lib/strategies/strategyFilters.ts`
- `src/lib/strategies/benchmarks.ts`
- `src/lib/strategies/familyComparison.ts`
- `src/lib/reports/csv.ts`
- `src/lib/reports/benchmarkCsv.ts`
- `src/lib/reports/markdown.ts`
- `src/lib/dashboard.ts`
- `src/lib/i18n.ts`
- `src/components/StrategyTable.tsx`
- `src/components/StrategyDetail.tsx`
- `src/cli/index.ts`
- `tests/unit/strategies.test.ts`
- `tests/unit/strategyFilters.test.ts`
- `tests/unit/dashboardData.test.ts`
- `docs/checkpoints/phase-2-spread-persistence-filters.md`

## Database Migrations

None. Strategy persistence stores the full strategy payload as JSON, so the new field is preserved without a schema migration.

## Commands Run

```bash
npm.cmd run typecheck
npm.cmd test -- tests/unit/strategyFilters.test.ts tests/unit/strategies.test.ts tests/unit/dashboardData.test.ts
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- scan --dry-run --top 5 --pool 50 --min-spread-persistence 0.5 --format json
git diff --check
git diff -- . ':!package-lock.json' | Select-String -Pattern 'DATABASE_URL|VERCEL_TOKEN|VERCEL_ORG_ID|VERCEL_PROJECT_ID|CRON_SECRET|SECRET|PASSWORD|TOKEN|postgres://|postgresql://' -CaseSensitive:$false
git ls-files .env.local .env .vercel node_modules .next
```

## Verification Result

- Typecheck passed with `next typegen && tsc --noEmit`.
- Focused strategy/filter/dashboard suites passed: 3 files, 35 tests.
- Lint passed with `eslint . --max-warnings=0`.
- Full test suite passed: 33 files, 399 tests.
- Production build passed and generated all current app and API routes.
- CLI scan with `--min-spread-persistence 0.5` returned 5 strategies from 50 candidates; returned minimum spread persistence was `0.5714`.
- `git diff --check` passed.
- Secret keyword scan over the diff returned no matches.
- `.env.local`, `.env`, `.vercel`, `node_modules`, and `.next` are not tracked by git.

## Strategy Test Result

- Every generated strategy now exposes a finite `spreadPersistence` value between 0 and 1.
- Graph-route playbooks include a spread persistence abort condition.
- Scanner filters can reject candidates below a minimum spread persistence threshold.
- Strategy Markdown and CSV exports include `spread_persistence`.
- Benchmark Markdown and CSV exports include average spread persistence and profile evidence.

## UI/Browser Verification

- Production build verified scanner and strategy detail routes compile with the new persistence UI.
- No live browser screenshot was run in this checkpoint because the change is a compact form/table metric addition covered by component typechecking and build output.

## Known Risks

- Graph-route spread persistence is a route-quality proxy from edge confidence, source quality, and route length; it is not a direct multi-window live fill measurement.
- Snapshot-derived spread persistence depends on available fixture/source price history and remains conservative when history is sparse.
- Production deployment remains blocked by missing GitHub/Vercel deploy secrets: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID`.
- Runtime production status still depends on a configured production origin through `POT_PRODUCTION_URL` or `REFRESH_URL`.

## Next Checkpoint

Continue Phase 2 with source-disagreement and spread-persistence UX refinements, or move back to Phase 1 deployment readiness once Vercel deploy secrets are configured.

## Commit Hash

Code checkpoint commit: `52610dcf4d690f8d49593538109ab1cae0bf72fa`

## Git Tag

`phase-2-spread-persistence-filters`
