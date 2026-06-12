# Checkpoint: phase-1-hourly-vercel-cron

## Phase

Phase 1: protected hourly production ingestion scheduling.

## Objective

Align the deployable Vercel Cron registration with the Phase 1 requirement that production ingestion runs hourly through the protected `/api/cron/refresh` endpoint.

## Completed Work

- Changed `vercel.json` cron schedule for `/api/cron/refresh` from daily `0 0 * * *` to hourly `0 * * * *`.
- Updated ingestion status constants so `schedule` now matches `targetSchedule`.
- Updated cron readiness notes to report the Vercel Cron hourly target as matched.
- Kept GitHub Actions as a secondary hourly refresh fallback for recovery and scheduler evidence.
- Updated deployment documentation to describe hourly Vercel Cron plus GitHub Actions fallback behavior.
- Updated cron, ingestion, dashboard, database, and phase verification tests for the hourly Vercel Cron schedule.

## Changed Files

- `docs/checkpoints/phase-1-hourly-vercel-cron.md`
- `docs/deployment.md`
- `src/lib/ingestion/phase1Verification.ts`
- `src/lib/ingestion/status.ts`
- `tests/unit/dashboard.test.ts`
- `tests/unit/db.test.ts`
- `tests/unit/ingestionApi.test.ts`
- `tests/unit/ingestionStatus.test.ts`
- `tests/unit/phaseVerification.test.ts`
- `tests/unit/vercelConfig.test.ts`
- `vercel.json`

## Database Migrations

None.

This checkpoint only changes scheduler configuration, public readiness metadata, documentation, and tests.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/vercelConfig.test.ts tests/unit/db.test.ts tests/unit/ingestionStatus.test.ts tests/unit/ingestionApi.test.ts tests/unit/phaseVerification.test.ts tests/unit/dashboard.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent test
npm.cmd --silent run lint
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
npm.cmd run start -- --hostname 0.0.0.0 --port 4173
Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:4173/api/ingestion" -TimeoutSec 30
npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes
npm.cmd exec --package vercel@54.9.1 -- vercel inspect https://pot-puce-seven.vercel.app
```

## Verification Result

- Targeted cron/ingestion tests passed: 6 files, 75 tests.
- Typecheck passed.
- Full unit suite passed: 22 files, 225 tests.
- Lint passed.
- Production build passed and generated `/api/cron/refresh` and `/api/ingestion`.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing environment configuration.
  - cron readiness now reports `schedule: 0 * * * *` and `target schedule: 0 * * * *`.
  - protected cron readiness still needs `CRON_SECRET or POE2ARB_REFRESH_SECRET` and `DATABASE_URL`.
  - bounded Phase 1 unit suite passed: 11 files, 156 tests.

## Data Verification

- No cache files or Postgres rows were written.
- The protected refresh endpoint path remains `/api/cron/refresh`.
- GitHub Actions refresh workflow remains configured as an hourly fallback at `7 * * * *`.

## Strategy Test Result

No strategy generation, ranking, persistence, or execution-playbook logic changed in this checkpoint.

## UI / Browser Verification

- Restarted local production preview on `http://localhost:4173/`.
- `GET /api/ingestion` returned HTTP 200.
- The response included:
  - `cron.schedule: 0 * * * *`,
  - `cron.targetSchedule: 0 * * * *`,
  - `cron.scheduleMatchesTarget: true`,
  - `cron.fallbackScheduler.schedule: 7 * * * *`,
  - `cron.missingRequirements: CRON_SECRET or POE2ARB_REFRESH_SECRET, DATABASE_URL`.

## Production Deployment Verification

- Implementation commit `523625d04e812c28f67835b101c61266cd0c7524` was pushed to `origin/main`.
- Git tag `phase-1-hourly-vercel-cron-prod` was pushed.
- Manual production deploy command was attempted:
  - `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
- Vercel deployment is externally blocked:
  - `reason: deploy_failed`
  - `Error: Your Team exceeded our fair use limits and has been blocked.`
  - `Learn More: http://vercel.link/fair-use`
- Production alias inspection still points to the previous ready deployment:
  - alias: `https://pot-puce-seven.vercel.app`
  - deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - deployment url: `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
  - created: `Fri Jun 12 2026 22:58:02 GMT+0800`

## Known Risks

- If the connected Vercel project or account rejects hourly Cron because of plan, account, or usage limits, deployment can still fail even though the repository configuration now matches the Phase 1 target.
- The GitHub Actions hourly fallback remains available for refresh continuity while Vercel production deployment is externally blocked.

## Next Checkpoint

Continue removing Phase 1 operational blockers, especially production `DATABASE_URL`, protected cron secrets, and remote/local warehouse sync evidence.

## Commit Hash

`523625d04e812c28f67835b101c61266cd0c7524`

## Git Tag

`phase-1-hourly-vercel-cron-prod`
