# Checkpoint: phase-1-vercel-cron-hobby-fallback

## Phase

Phase 1: Postgres Data Foundation

## Objective

Keep the production Vercel deployment valid on the currently connected Hobby account while preserving the Phase 1 hourly ingestion target as an explicit unmet readiness requirement.

## Completed Work

- Changed the deployed Vercel Cron expression for `/api/cron/refresh` from hourly `0 * * * *` to daily `0 0 * * *`.
- Added `CRON_REFRESH_TARGET_SCHEDULE` so the Phase 1 hourly target remains visible in code and API readiness.
- Added `scheduleMatchesTarget` to cron readiness so the app reports the current plan limitation instead of silently treating daily cron as complete.
- Added `Vercel Pro plan for hourly cron` to cron readiness missing requirements while the deployed schedule does not match the hourly target.
- Updated the Sources page to show both the deployed cron schedule and target hourly schedule.
- Updated cron, database, and dashboard tests for the plan-limited readiness state.

## Changed Files

- `vercel.json`
- `src/lib/ingestion/status.ts`
- `src/app/sources/page.tsx`
- `tests/unit/dashboard.test.ts`
- `tests/unit/db.test.ts`
- `tests/unit/vercelConfig.test.ts`

## Database Migrations

No new migration. This checkpoint only changes Vercel scheduling and readiness reporting.

## Production Deployment Finding

The hourly Vercel Cron configuration from `phase-1-vercel-hourly-cron-config` failed production deployment on the connected account.

```text
Command: npm.cmd exec --package vercel@54.9.1 -- vercel deploy --prod --yes
Error: Hobby accounts are limited to daily cron jobs. This cron expression (0 * * * *) would run more than once per day. Upgrade to the Pro plan to unlock all Cron Jobs features on Vercel.
```

That means the earlier hourly config commit and tag were correct for the product target but not deployable on the currently connected Vercel plan. This checkpoint supersedes that deployment posture without rewriting history.

## Commands Run

```bash
npm.cmd test -- tests/unit/vercelConfig.test.ts tests/unit/dashboard.test.ts tests/unit/db.test.ts
npm.cmd run typecheck
npm.cmd run build
npm.cmd run lint
npm.cmd test
npm.cmd --silent run cli -- data audit --remote --local --format json
npm.cmd --silent run cli -- data refresh --dry-run --format json
git diff --check
git diff -U0 | Select-String -Pattern 'PASSWORD|PRIVATE KEY|BEGIN RSA|BEGIN OPENSSH|TOKEN|SECRET' -CaseSensitive
```

## Verification Result

- Targeted tests passed: 3 files, 31 tests.
- Full test suite passed: 9 files, 84 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Production build passed and generated the current app and API routes.
- Lint passed with `eslint . --max-warnings=0`.
- `vercelConfig.test.ts` now verifies `vercel.json` matches the deployed daily schedule while readiness still advertises the hourly target.
- `git diff --check` passed with only CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values.

## Production Deployment Verification

- `npm.cmd exec --package vercel@54.9.1 -- vercel deploy --prod --yes` passed after the deployed cron schedule was changed to daily.
- Vercel deployment `dpl_FXrnGaevKAn7Df4UeTF1tXXscuZS` reached `READY` for commit `0216fa446849ff9eae000d3cb9ac4ca6ce233995`.
- Production alias `https://pot-puce-seven.vercel.app` points to `https://pot-iayo04p3z-weiliangzeng03-9504s-projects.vercel.app`.
- `https://pot-puce-seven.vercel.app/api/ingestion` returned `cron.schedule: "0 0 * * *"`, `cron.targetSchedule: "0 * * * *"`, `cron.scheduleMatchesTarget: false`, and missing requirements `DATABASE_URL` plus `Vercel Pro plan for hourly cron`.
- `https://pot-puce-seven.vercel.app/sources` rendered the warehouse rows `cron schedule = 0 0 * * *`, `target schedule = 0 * * * *`, `schedule matches target = no`, and `cron missing = DATABASE_URL, Vercel Pro plan for hourly cron`.
- `https://pot-puce-seven.vercel.app/api/cron/refresh` without an authorization secret returned HTTP 401 with `Unauthorized refresh secret.`
- Vercel runtime logs for the production deployment showed no `error` or `fatal` logs in the 30 minute window checked after deployment.

## Data Verification

- `data audit --remote --local --format json` reported local cache counts: 1080 assets, 1080 market snapshots, 1400 exchange pairs, 7522 item history rows, 7522 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T19:00:00.000Z`, and latest snapshot hash `8c0feb8a8015a8d822ca2eb919e8acd42b92b5cbf84357c5ce6ca64ff6601e62`.
- Remote warehouse comparison remains `not_configured` because `DATABASE_URL` is not configured.
- Local warehouse comparison remains `not_configured` because `POT_LOCAL_DATABASE_URL` is not configured.
- `data refresh --dry-run --format json` reported `dryRun: true`, `localCacheWritten: false`, `postgresWritten: false`, 1080 assets, 1080 market snapshots, 1400 exchange pairs, 7522 item history rows, 7522 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T20:00:00.000Z`, and latest snapshot hash `58f81d9df338821e6c50b37b4193c3f237bba2741cfd0a1d5275148108f50672`.

## Known Risks

- This does not satisfy the Phase 1 hourly cron requirement. The connected Vercel account must support more-than-daily Cron Jobs before `CRON_REFRESH_SCHEDULE` can safely return to `0 * * * *`.
- `DATABASE_URL` is still required before scheduled refreshes can persist authoritative hourly snapshots to cloud Postgres.
- `POT_LOCAL_DATABASE_URL` is still required before local warehouse sync can be verified.
- The cron route remains secret-protected in production; unauthorized calls should continue to return 401.
- poe.ninja remains degraded with current public endpoint behavior; POE2Scout remains the primary live source.

## Next Checkpoint

Upgrade the connected Vercel project/account to a plan that supports hourly Cron Jobs, change `CRON_REFRESH_SCHEDULE` back to `0 * * * *`, redeploy production, then configure `DATABASE_URL` and verify scheduled refreshes write to cloud Postgres.

## Commit Hash

`0336cec5f3e8250ed897f8ba21a197c238802ae7`

## Git Tag

`phase-1-vercel-cron-hobby-fallback-prod`
