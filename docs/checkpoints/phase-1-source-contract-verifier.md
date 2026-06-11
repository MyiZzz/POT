# Checkpoint: phase-1-source-contract-verifier

## Phase

Phase 1: Postgres data foundation and full market ingestion.

## Objective

Make `phase verify --include-unit-tests` prove the primary data-source contract tests, not only database/idempotency tests, so POE2Scout and poe.ninja response-shape drift remains part of checkpoint evidence.

## Completed Work

- Added `tests/unit/sources.test.ts` to the nested Phase 1 verifier unit suite.
- Added `tests/unit/refresh.test.ts` to the nested Phase 1 verifier unit suite.
- Increased the nested verifier unit-test timeout from 45 seconds to 60 seconds to keep the larger bounded suite stable.
- Updated the Phase 1 verification check label from `Idempotent upsert test` to `Bounded Phase 1 unit suite` while preserving the existing check id for compatibility.
- Updated warning evidence to name source-shape, refresh persistence, idempotent upsert, sync, strategy, and CLI coverage.
- Updated the README `phase verify` description to match the expanded checkpoint evidence.

## Changed Files

- `docs/checkpoints/phase-1-source-contract-verifier.md`
- `README.md`
- `src/cli/index.ts`
- `src/lib/ingestion/phase1Verification.ts`
- `tests/unit/phaseVerification.test.ts`

## Runtime Data Updated

No runtime market data was intentionally changed by this checkpoint.

## Database Migrations

None.

This checkpoint only expands local verification evidence.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/sources.test.ts tests/unit/refresh.test.ts tests/unit/phaseVerification.test.ts
npm.cmd --silent run cli -- phase verify --include-unit-tests --format json
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
```

## Verification Result

- Targeted source/refresh/verifier tests passed: 3 files, 43 tests.
- `phase verify --include-unit-tests --format json` completed with nested unit evidence: 7 files, 114 tests.
- The nested verifier command now includes `tests/unit/sources.test.ts` and `tests/unit/refresh.test.ts`.
- Full unit suite passed: 17 files, 172 tests.
- Typecheck passed.
- Lint passed.
- Production build passed.

## Strategy Test Result

Existing strategy, benchmark, backtest, dashboard, database, refresh, source, production smoke, and quant tests passed as part of the full suite. This checkpoint does not change strategy ranking or route math.

## UI / Browser Verification

No browser UI changed. `npm.cmd --silent run build` verified the app and API route graph.

## Known Risks

- This improves checkpoint evidence but does not resolve external Phase 1 blockers: `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, production cache freshness, or hourly scheduler plan support.
- The nested unit suite is still bounded and local; it does not replace live production source validation.

## Next Checkpoint

Continue Phase 1 by reducing production cache freshness risk or wiring database-backed ingestion once `DATABASE_URL` is available.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-source-contract-verifier-prod`
