# Checkpoint: phase-1-hourly-fallback-readiness

## Phase

Phase 1: production refresh scheduling and readiness reporting.

## Objective

Treat the configured GitHub Actions hourly cache refresh fallback as satisfying the production hourly scheduler requirement while the Vercel Cron entry remains daily on the current plan.

## Completed Work

- Updated cron readiness so the scheduler requirement is satisfied when either Vercel Cron matches the hourly target or the GitHub Actions fallback is hourly.
- Kept `scheduleMatchesTarget: false` visible while Vercel Cron remains daily.
- Updated cron readiness notes to state that GitHub Actions covers the hourly cadence while Vercel Cron remains plan-limited.
- Updated Phase 1 verifier notes to report the actual cron missing requirements instead of a fixed Vercel plan message.
- Removed the Vercel Pro plan item from Phase 1 blockers when the hourly fallback is configured.
- Preserved the generic scheduler action item for the future case where neither Vercel Cron nor the fallback is hourly.
- Updated ingestion, phase verification, production smoke, and Vercel config tests for the new readiness contract.

## Changed Files

- `docs/checkpoints/phase-1-hourly-fallback-readiness.md`
- `src/lib/ingestion/phase1Verification.ts`
- `src/lib/ingestion/status.ts`
- `tests/unit/db.test.ts`
- `tests/unit/ingestionApi.test.ts`
- `tests/unit/ingestionStatus.test.ts`
- `tests/unit/phaseVerification.test.ts`
- `tests/unit/productionSmoke.test.ts`
- `tests/unit/vercelConfig.test.ts`

## Runtime Data Updated

No runtime market data was intentionally changed by this checkpoint.

## Database Migrations

None.

This checkpoint only changes readiness reporting and verification expectations.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/db.test.ts tests/unit/vercelConfig.test.ts tests/unit/ingestionStatus.test.ts tests/unit/ingestionApi.test.ts tests/unit/phaseVerification.test.ts tests/unit/productionSmoke.test.ts
npm.cmd --silent test -- tests/unit/phaseVerification.test.ts tests/unit/db.test.ts tests/unit/vercelConfig.test.ts tests/unit/ingestionStatus.test.ts tests/unit/productionSmoke.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
git diff --check
git diff -- . | Select-String -Pattern 'postgres://|postgresql://|sk-[A-Za-z0-9]|xox[baprs]-|gh[pousr]_[A-Za-z0-9]|vercel_[A-Za-z0-9]|DATABASE_URL\\s*=' | Select-String -NotMatch 'Select-String -Pattern'
```

## Verification Result

- Targeted readiness/status/production smoke tests passed: 6 files, 66 tests.
- Retested verifier note coverage after removing the stale plan wording: 5 files, 64 tests.
- Full unit suite passed: 18 files, 178 tests.
- Typecheck passed.
- Lint passed.
- Production build passed.
- `git diff --check` passed.
- Diff secret scan only reported Git line-ending warnings; no credential URLs or tokens were introduced.

## Strategy Test Result

Existing strategy, benchmark, backtest, dashboard, database, refresh, source, production smoke, market, and quant tests passed as part of the full suite. This checkpoint does not change strategy ranking, graph search, route math, or execution recommendations.

## UI / Browser Verification

No browser UI changed. `npm.cmd --silent run build` verified the app and API route graph.

## Known Risks

- The GitHub Actions hourly fallback must remain configured and healthy for the hourly scheduler requirement to stay satisfied on the current Vercel plan.
- Phase 1 still requires `DATABASE_URL` plus remote and local warehouse sync before the warehouse-backed path is complete.
- `scheduleMatchesTarget` remains `false` until Vercel Cron itself can run hourly.

## Next Checkpoint

Deploy this readiness update, then verify production `/api/ingestion`, production smoke, and Phase 1 verification no longer list the Vercel Pro cron plan as a blocker.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-hourly-fallback-readiness-prod`
