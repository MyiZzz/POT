# Checkpoint: phase-4-volatility-breakout

## Phase

Phase 4: Long-Term Quant Signals

## Objective

Make the volatility compression / breakout signal detect a real breakout after a prior low-volatility window instead of letting the breakout candle hide the compression state.

## Completed Work

- Added a regression test for an asset with several compressed hourly prices followed by an 8% breakout.
- Changed `volatility_breakout` compression detection to use the returns before the latest move.
- Added `priorVolatility` to the signal metrics so reports can explain why a breakout was classified.
- Verified the CLI quant scan emits a real `volatility_breakout` / `Watch` signal with `priorVolatility`, `compression`, and `breakout` metrics.

## Changed Files

- `src/lib/quant/signals.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

None. This checkpoint only changes quant signal classification logic and tests.

## Commands Run

```bash
npm.cmd test -- tests/unit/quantSignals.test.ts
npm.cmd --silent run cli -- quant scan --format json
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd --silent run cli -- phase verify --include-unit-tests --format json
npm.cmd run build
git diff --check
git diff -- src/lib/quant/signals.ts tests/unit/quantSignals.test.ts | Select-String -Pattern 'postgres://[^\s]|POSTGRES://[^\s]|eyJ[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9]{20,}|BEGIN .*PRIVATE KEY|VERCEL_TOKEN=' -CaseSensitive
```

## Verification Result

- The new quant regression test failed before the implementation change with `Expected: "Watch"; Received: "Experimental"`.
- Targeted quant tests passed after the fix: 1 file and 11 tests.
- CLI `quant scan --format json` emitted `Origin Cradle` as `volatility_breakout` with `label: "Watch"`, `priorVolatility: 0.011409555340121762`, `compression: 1`, and `breakout: 1`.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `eslint . --max-warnings=0`.
- Full test suite passed: 10 files and 104 tests.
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

- `volatility_breakout` now evaluates compression on the prior return window and keeps the latest move as the breakout trigger.
- The synthetic compressed-breakout asset is classified as `Watch` only when `priorVolatility < 0.025` and `abs(latestMove) > 0.04`.
- The generated metrics now include both full-window `volatility` and `priorVolatility`.

## UI / Browser Verification

No UI change. `npm.cmd run build` verified the app and API route graph compiles.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- Quant signals still use available cache history until Postgres league history is configured.
- This checkpoint improves one signal family; it does not complete full season-level quant validation.
- Live connected warehouse checks remain unverified until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.
- Hourly Vercel Cron remains blocked by the current deployed cron schedule and plan capability.

## Next Checkpoint

Continue Phase 4 by tightening long-term signal backtest evidence and by-family/category performance visibility.

## Commit Hash

Recorded by the git commit and production tag for this checkpoint.

## Git Tag

`phase-4-volatility-breakout-prod`
