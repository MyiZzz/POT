# Checkpoint: phase-4-quant-backtest-label-api

## Phase

Phase 4: Long-Term Quant Signals

## Objective

Expose quant signal label drilldowns through the web API so Watch, Accumulate Candidate, Avoid / Distribution Risk, and Experimental backtests can be requested directly.

## Completed Work

- Added `parseQuantSignalLabel` for safe label parsing and URL-friendly aliases.
- Added `/api/quant/backtest?label=...` support.
- Supported aliases including `watch`, `accumulate_candidate`, `avoid_distribution_risk`, and `experimental`.
- Added tests for label parsing, label-filtered quant backtests, and the API route.

## Changed Files

- `src/app/api/quant/backtest/route.ts`
- `src/lib/quant/signals.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

None. This checkpoint only changes quant backtest API filtering and tests.

## Commands Run

```bash
npm.cmd test -- tests/unit/quantSignals.test.ts
npx.cmd tsx - # direct API route probe for label=avoid_distribution_risk
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd --silent run cli -- phase verify --include-unit-tests --format json
npm.cmd run build
git diff --check
git diff -- src/app/api/quant/backtest/route.ts src/lib/quant/signals.ts tests/unit/quantSignals.test.ts | Select-String -Pattern 'postgres://[^\s]|POSTGRES://[^\s]|eyJ[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9]{20,}|BEGIN .*PRIVATE KEY|VERCEL_TOKEN=' -CaseSensitive
```

## Verification Result

- Targeted quant tests passed: 1 file and 14 tests.
- Direct API route probe for `label=avoid_distribution_risk` returned only `Avoid / Distribution Risk` trades, with Watch count 0.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `eslint . --max-warnings=0`.
- Full test suite passed: 10 files and 107 tests.
- Phase 1 verifier remained at 9 pass, 0 warning, and 3 blocked.
- Production build passed and generated all current app and API routes.
- `git diff --check` passed with only Windows LF-to-CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values in the implementation diff.

## Data Verification

- Not a database-ingestion change.
- Phase 1 verifier still confirms source validation, dry-run ingestion, migration dry-runs, row count audit, latest snapshot audit, raw sample audit, degraded-source handling, and idempotent upsert unit evidence.
- Remote warehouse sync remains blocked because `DATABASE_URL` is not configured.
- Local warehouse sync remains blocked because `POT_LOCAL_DATABASE_URL` is not configured.
- Protected hourly cron readiness remains blocked by missing production database configuration and the Vercel hourly cron plan requirement.

## Strategy Test Result

Not a short-term strategy change. Existing strategy tests remained covered by the full suite.

## Quant Test Result

- Quant backtests can now be drilled down by signal label through the public API.
- Invalid labels are ignored safely and leave the existing unfiltered behavior intact.
- Label-filtered reports keep by-label stats coherent: the requested label count equals the returned trade count and other label buckets are zero.

## UI / Browser Verification

No UI change. `npm.cmd run build` verified the app and API route graph compiles.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- Quant backtests still use cache-derived history until Postgres quant signal persistence is configured.
- This checkpoint exposes label drilldowns; it does not add a new visible UI selector.
- Live connected warehouse checks remain unverified until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.
- Hourly Vercel Cron remains blocked by the current deployed cron schedule and plan capability.

## Next Checkpoint

Continue Phase 4 by adding UI controls for quant label drilldowns or by moving quant signal persistence forward after database credentials are available.

## Commit Hash

Recorded by the git commit and production tag for this checkpoint.

## Git Tag

`phase-4-quant-backtest-label-api-prod`
