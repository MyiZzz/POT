# Checkpoint: phase-1-migration-schema-contract

## Phase

Phase 1: Postgres Data Foundation

## Objective

Make Phase 1 verification prove that the migration dry-run schema still covers the required warehouse tables and hourly idempotency keys before Postgres writes are enabled.

## Completed Work

- Added a `migration_schema_contract` gate to the Phase 1 verifier.
- The new gate checks migration dry-run SQL for every `REQUIRED_TABLES` entry.
- The new gate checks the hourly snapshot and exchange-pair primary keys used for idempotent ingestion.
- Updated Phase verifier tests to use the real migration SQL instead of a simplified schema fixture.
- Added a negative Phase verifier test proving missing tables and missing hourly keys block the schema contract gate.
- Refreshed the Blob-backed market cache and latest strategy cache after validation.

## Changed Files

- `src/lib/ingestion/phase1Verification.ts`
- `tests/unit/phaseVerification.test.ts`
- `docs/checkpoints/phase-1-migration-schema-contract.md`

## Runtime Data Updated

- Vercel Blob `pot-cache/market-state.json`
- Vercel Blob `pot-cache/latest-strategies.json`

## Database Migrations

None. This checkpoint verifies the current migration schema contract without changing the schema.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/phaseVerification.test.ts
npm.cmd test -- tests/unit/db.test.ts tests/unit/phaseVerification.test.ts tests/unit/syncPull.test.ts tests/unit/cli.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- data refresh --format json
npm.cmd --silent run cli -- scan --dry-run --top 20 --format json
npm.cmd --silent run cli -- phase verify --include-unit-tests --format json
```

## Verification Result

- Phase verifier tests passed: 1 file, 4 tests.
- Phase verifier embedded unit evidence passed: 4 files, 53 tests.
- Full unit suite passed: 13 files, 132 tests.
- Typecheck, lint, and production build passed.
- Final Phase verifier result: 12 pass, 0 warning, 3 blocked.
- Remaining Phase verifier blockers: `remote_sync_audit`, `local_sync_audit`, and `cron_readiness`.

## Data Verification

- Refreshed market cache timestamp: `2026-06-10T13:38:41.242Z`.
- Refreshed market cache scale: 1129 market snapshots, 3106 exchange edges, and 29 raw samples.
- Refreshed source health: `poe2scout:degraded`, `poe_ninja:ok`, `poe2db:ok`.
- Final Phase verifier generated at: `2026-06-10T13:41:47.964Z`.
- Final Phase verifier cache freshness: `fresh`, age 3 minutes, target 60 minutes.
- Final migration schema contract evidence: 18 required tables, no missing tables, hourly snapshot key present, hourly exchange pair key present.
- Final Phase verifier dry-run evidence: 1044 assets, 1044 market snapshots, 3106 exchange pairs, 29 raw samples, latest snapshot hash `383deeb0d8d596d11a197255ea73cde9315c4f5a9d75e4edf971dd4a184c27af`.

## Strategy Test Result

- `scan --dry-run --top 20 --format json` generated 20 latest strategies from the refreshed cache.
- Top refreshed strategy: `cross_currency_flip`, net ROI `168.2174`, risk `high`.
- Next strategy validation target: `2026-06-10T14:38:41.242Z`.

## UI / Browser Verification

No UI code changed. Production API smoke verification is recorded in the run handoff after deployment.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- Cloud Postgres remains unavailable until `DATABASE_URL` is configured.
- Local Postgres sync remains unavailable until `POT_LOCAL_DATABASE_URL` is configured.
- Hourly Vercel Cron still depends on production secret and plan/runtime conditions already reported by the Phase verifier.
- The quant API route test can exceed Vitest's 5 second per-test timeout when run concurrently with build/lint on this local machine; it passed when rerun directly and in the sequential full suite.

## Next Checkpoint

Continue Phase 1 by configuring Postgres credentials or hardening the remaining non-credential-dependent migration, audit, and sync gates.

## Commit Hash

Recorded by the git commit and production tag for this checkpoint.

## Git Tag

`phase-1-migration-schema-contract-prod`
