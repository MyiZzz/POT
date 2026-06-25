# Phase 2 Route Capacity Evidence Gate

Date: 2026-06-26
Phase: Phase 2
Git tag: `phase-2-route-capacity-evidence-gate`
Code commit: `7f11887b995a3b73d7e785c9ada43f0c0692dc8b`

## Objective

Prevent graph-route strategy output from showing executable capacity when the route has no observed volume or stock evidence, and make cross-source spread category grouping auditable in CSV exports.

## Completed Work

- Changed graph route capacity fallback so missing `volumeEx` and missing `stock` produce zero capacity instead of a synthetic 100 Ex floor.
- Rejected graph route candidates whose minimum executable capital exceeds the route capacity floor.
- Added cross-source source-ref category metadata so grouped spreads expose the category basis used by the scanner.
- Exported strategy source-ref categories in CSV as `category=...`.
- Added regression tests for thin-capacity routes, unknown-capacity routes, and cross-source category evidence.

## Changed Files

- `src/lib/strategies/graph/routePricing.ts`
- `src/lib/strategies/triangularArbitrage.ts`
- `src/lib/strategies/crossCurrencyFlip.ts`
- `src/lib/reports/csv.ts`
- `src/lib/types.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

- None

## Commands Run

- `npm.cmd test -- tests/unit/strategies.test.ts`
- `npm.cmd run typecheck`
- `npm.cmd run lint`
- `npm.cmd test`
- `npm.cmd run build`
- `git diff --check`
- Changed-diff sensitive value scan for the changed files.
- `npm.cmd run cli -- phase verify --local-only --include-unit-tests --format json`

## Verification Result

- Focused strategy test file passed: 36 tests.
- Typecheck passed.
- Lint passed.
- Full test suite passed: 37 files, 477 tests.
- Production build passed.
- `git diff --check` passed with only Windows line-ending warnings.
- Changed-diff sensitive value scan found no likely secrets.
- Local-only phase verifier returned `ok: no` with 26 passed, 1 warning, and 1 blocked check.

## Strategy Test Result

- Graph routes without observed volume or stock capacity are rejected instead of reporting a synthetic capacity floor.
- Graph routes whose minimum recommended execution size exceeds route capacity are rejected.
- Cross-source spread source refs preserve category evidence and export it in CSV.

## UI/Browser Verification

- Browser verification not run; this is a strategy engine and report-export fix covered by unit tests, full test suite, and production build.

## Known Risks

- Local warehouse verification remains blocked because Docker is not available and `POT_LOCAL_DATABASE_URL` is not configured.
- Vercel deployment and production environment work is intentionally deferred until local goal work is complete.
- Local-only JSON phase reports still expose the production cron readiness object even though local checks skip cron readiness; this is the next local verifier cleanup candidate.

## Next Checkpoint

- Make local-only phase verification JSON mark production cron readiness as skipped or omit active production cron blockers from local-scope reports.
