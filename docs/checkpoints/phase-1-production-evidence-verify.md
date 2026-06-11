# Checkpoint: phase-1-production-evidence-verify

## Phase

Phase 1: Postgres Data Foundation

## Objective

Allow Phase 1 verification to include read-only production deployment evidence so local shell environment gaps are not confused with the actual Vercel runtime state.

## Completed Work

- Added optional `--production-url` support to `npm run cli -- phase verify`.
- Reused the existing production smoke probe so Phase verification can read deployed `/api/ingestion` evidence.
- Merged production cron evidence into the Phase 1 cron readiness check when production evidence is available.
- Added a `production_deployment_smoke` verification check to the Phase 1 report.
- Documented the production-evidence verification command in deployment docs.
- Added unit coverage proving that production cron protection removes local-only `CRON_SECRET` noise from cron missing requirements.

## Changed Files

- `docs/checkpoints/phase-1-production-evidence-verify.md`
- `docs/deployment.md`
- `src/cli/index.ts`
- `src/lib/ingestion/phase1Verification.ts`
- `tests/unit/phaseVerification.test.ts`

## Runtime Data Updated

None. This checkpoint changes CLI verification, reporting, documentation, and tests only.

## Database Migrations

None.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/phaseVerification.test.ts tests/unit/productionSmoke.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test -- tests/unit/cli.test.ts tests/unit/phaseVerification.test.ts tests/unit/productionSmoke.test.ts
git diff --check
npm.cmd --silent run cli -- phase verify --production-url https://pot-puce-seven.vercel.app --proxy http://127.0.0.1:7890 --include-unit-tests --format json
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent test -- tests/unit/quantSignals.test.ts
npm.cmd --silent test
npm.cmd --silent run cli -- phase verify --production-url https://pot-puce-seven.vercel.app --proxy http://127.0.0.1:7890 --include-unit-tests --format json
```

## Verification Result

- Targeted Phase/production smoke tests passed: 2 files, 7 tests.
- CLI/Phase/production smoke tests passed: 3 files, 9 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed after sequential rerun: 15 files, 139 tests.
- Production build passed.
- Final Phase verifier with production evidence: 13 pass, 0 warning, 3 blocked.
- Production deployment smoke check inside Phase verifier: pass.
- Cron readiness now reports missing requirements as `DATABASE_URL` and `Vercel Pro plan for hourly cron`; local-only `CRON_SECRET` absence is not treated as a production blocker when deployed `/api/ingestion` proves cron protection.

## Data Verification

- Final Phase verifier generated at: `2026-06-11T09:00:56.896Z`.
- Dry-run ingestion evidence: 1129 assets, 1129 market snapshots, 2966 exchange pairs, 29 raw samples.
- Dry-run latest snapshot hour: `2026-06-11T09:00:00.000Z`.
- Dry-run latest snapshot hash: `8d5d213004ad86814f813d6da82de143d0b783df12182b5b88e50ba398308386`.
- Local saved cache freshness: `fresh`, age 56 minutes, target 60 minutes.

## Strategy Test Result

Not applicable. Strategy logic was not changed.

## UI / Browser Verification

No UI code changed.

## Production Deployment Verification

To be recorded after the connected Vercel production deployment completes.

## Known Risks

- Cloud Postgres remains unavailable until `DATABASE_URL` is configured.
- Local Postgres sync remains unavailable until `POT_LOCAL_DATABASE_URL` is configured.
- Vercel hourly cron remains plan-limited unless the project is upgraded or the GitHub Actions fallback remains configured.
- Running the full unit suite concurrently with `next build` can still make the quant API route test exceed its 5 second per-test timeout; sequential reruns passed and should be used for checkpoint evidence.

## Next Checkpoint

Configure or validate the production Postgres path, then rerun `db migrate`, persisted refresh, remote sync audit, and `deploy smoke --require-phase-ready`.

## Commit Hash

Recorded by the git commit and production tag for this checkpoint.

## Git Tag

`phase-1-production-evidence-verify-prod`
