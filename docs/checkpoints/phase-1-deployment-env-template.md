# Checkpoint: phase-1-deployment-env-template

## Phase

Phase 1: Postgres Data Foundation

## Objective

Reduce production setup drift by making the deployment environment template and runbook cover every Phase 1 cache, warehouse, and scheduler variable required by the current verifier blockers.

## Completed Work

- Added `REFRESH_URL` to `.env.example` for the GitHub Actions hourly fallback.
- Updated deployment documentation with `POE2ARB_REFRESH_SECRET` and `POT_LOCAL_DATABASE_URL`.
- Clarified that `DATABASE_URL` is the production/cloud authority.
- Clarified that `POT_LOCAL_DATABASE_URL` is only used by explicit local-target CLI commands.
- Clarified that `REFRESH_URL` is a GitHub Actions repository secret, not a Vercel runtime variable.
- Added a `vercelConfig` unit test that checks `.env.example` and `docs/deployment.md` cover the Phase 1 deployment variables.
- Refreshed the Blob-backed market cache and latest strategy cache after validation.

## Changed Files

- `.env.example`
- `docs/deployment.md`
- `tests/unit/vercelConfig.test.ts`
- `docs/checkpoints/phase-1-deployment-env-template.md`

## Runtime Data Updated

- Vercel Blob `pot-cache/market-state.json`
- Vercel Blob `pot-cache/latest-strategies.json`

## Database Migrations

None. This checkpoint documents the environment required to run the existing migrations and cron path.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/vercelConfig.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- data refresh --format json
npm.cmd --silent run cli -- scan --dry-run --top 20 --format json
npm.cmd --silent run cli -- phase verify --include-unit-tests --format json
```

## Verification Result

- Vercel config and deployment docs tests passed: 1 file, 4 tests.
- Full unit suite passed: 13 files, 133 tests.
- Typecheck, lint, and production build passed.
- Final Phase verifier result: 12 pass, 0 warning, 3 blocked.
- Remaining Phase verifier blockers: `remote_sync_audit`, `local_sync_audit`, and `cron_readiness`.

## Data Verification

- Refreshed market cache timestamp: `2026-06-11T06:42:23.119Z`.
- Refreshed market cache scale: 1129 market snapshots, 3016 exchange edges, and 29 raw samples.
- Refreshed source health: `poe2scout:degraded`, `poe_ninja:ok`, `poe2db:ok`.
- Final Phase verifier generated at: `2026-06-11T06:46:09.865Z`.
- Final Phase verifier cache freshness: `fresh`, age 4 minutes, target 60 minutes.
- Final Phase verifier dry-run evidence: 1129 assets, 1129 market snapshots, 3016 exchange pairs, 29 raw samples, latest snapshot hash `5b0122f56a8457aaa8ac49cdf5de3513ee1eaee6a3f66b9643772844bc159ea6`.

## Strategy Test Result

- `scan --dry-run --top 20 --format json` generated 20 latest strategies from the refreshed cache.
- Top refreshed strategy: `cross_currency_flip`, net ROI `69.0498`, risk `high`.
- Next strategy validation target: `2026-06-11T07:42:23.119Z`.

## UI / Browser Verification

No UI code changed. Production API smoke verification is recorded in the run handoff after deployment.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- Cloud Postgres remains unavailable until `DATABASE_URL` is configured.
- Local Postgres sync remains unavailable until `POT_LOCAL_DATABASE_URL` is configured.
- Hourly Vercel Cron still depends on production secret and plan/runtime conditions already reported by the Phase verifier.

## Next Checkpoint

Continue Phase 1 by configuring Postgres credentials or hardening the remaining non-credential-dependent migration, audit, sync, and cron readiness gates.

## Commit Hash

Recorded by the git commit and production tag for this checkpoint.

## Git Tag

`phase-1-deployment-env-template-prod`
