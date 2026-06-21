# Checkpoint: Phase 3 Scanner Filter Regression Coverage

- checkpoint name: phase-3-scanner-filter-regression-coverage
- phase: Phase 3 - Scanner And Dashboard Workflow
- created at: 2026-06-22T06:52:44+08:00
- implementation commit: 9851d8cee2c5b1d8cf8fb9dce0fcb84ea0aa1770
- git tag: phase-3-scanner-filter-regression-coverage

## Objective

Protect the scanner's shared filter contract across UI, API, and CLI entrypoints with direct regression coverage for the filter parser and strategy selection logic.

## Completed Work

- Added unit coverage for current and legacy scanner query params.
- Covered numeric bounds for ROI, liquidity, result limit, and scan pool parsing.
- Covered invalid enum fallback behavior for risk, strategy type, family, and freshness filters.
- Covered source-id trimming, source facet de-duplication, and stable source sorting.
- Covered combined ROI, liquidity, risk, type, family, source, and freshness filtering.
- Covered stale-only review filtering and invalid timestamp freshness handling.

## Changed Files

- `tests/unit/strategyFilters.test.ts`
- `docs/checkpoints/phase-3-scanner-filter-regression-coverage.md`

## Database Migrations

- None.

## Commands Run

```powershell
npm.cmd test -- --run tests/unit/strategyFilters.test.ts
npm.cmd test -- --run tests/unit/scannerPage.test.ts tests/unit/strategies.test.ts tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
Select-String -Path 'tests\unit\strategyFilters.test.ts' -Pattern 'api[_-]?key|password|token|DATABASE_URL=|CRON_SECRET=|REFRESH_URL=|POE2ARB|secret=' -CaseSensitive:$false
npm.cmd --silent run cli -- phase verify --include-unit-tests --format json --retry-count 0 --concurrency 2 --timeout-ms 10000
```

## Verification Result

- New scanner filter tests passed: 1 file, 7 tests.
- Adjacent scanner, strategy, and CLI tests passed: 3 files, 68 tests.
- Typecheck passed.
- Lint passed with zero warnings.
- Full unit suite passed: 33 files, 373 tests.
- Production build passed.
- Diff check passed; only the existing PowerShell profile warning and LF-to-CRLF Git warning were emitted.
- Sensitive scan found no secret-like strings in the changed test file.
- Phase verifier with bounded unit evidence remained `ok=false` with 26 passing checks, 1 warning, and 3 blocked checks.
- Phase verifier unit evidence passed: 12 files, 243 tests.
- Post-tag checkpoint docs coverage reported 307 tags, 306 docs, and 0 missing docs.

## Scanner Coverage Result

The regression suite now locks the shared scanner filter behavior used by:

- `/scanner` initial query parsing.
- `/api/strategies` request filtering.
- CLI strategy scan filtering.
- `StrategyTable` client-side filter controls.

Covered filter dimensions:

- minimum ROI percent,
- minimum liquidity score,
- risk level,
- strategy type,
- family label,
- source id,
- freshness window.

## Known Risks

- This checkpoint adds verification only; it does not change scanner ranking, ROI formulas, route generation, persistence, or execution rules.
- Vercel production remains externally disabled with no new deployment observed before this checkpoint.
- Phase 1 remote/local sync and protected cron readiness still require configured database URLs and production cron secrets.

## Next Checkpoint

- Continue Phase 3 by adding browser-level scanner state verification or tightening asset-detail UI smoke coverage without requiring database writes or direct production deployment.
