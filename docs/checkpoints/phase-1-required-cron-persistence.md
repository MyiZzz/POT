# Checkpoint: phase-1-required-cron-persistence

## Phase

Phase 1: Postgres data foundation.

## Objective

Make the scheduled production refresh path fail unless the cloud Postgres persistence path succeeds, so Phase 1 hourly ingestion cannot silently pass by only refreshing the file/Blob cache.

## Completed Work

- Updated the GitHub Actions hourly refresh job to call `/api/cron/refresh?force=1&persist=required`.
- Documented that the scheduled production job is expected to fail until Vercel has a working `DATABASE_URL`.
- Added a unit-test guard that verifies the scheduled workflow keeps the Authorization header and `persist=required` refresh URL.

## Changed Files

- `.github/workflows/refresh-market-cache.yml`
- `docs/deployment.md`
- `tests/unit/refresh.test.ts`

## Database Migrations

None. This checkpoint changes the scheduled refresh gate, not the schema.

## Commands Run

```bash
npm.cmd test -- tests/unit/refresh.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run cli -- sources validate --format json
npm.cmd run cli -- db migrate --dry-run --local --format json
npm.cmd run cli -- data refresh --dry-run --format json
npm.cmd run cli -- data audit --remote --local --format json
npm.cmd run cli -- sync status --remote --local --format json
git diff --check
```

Also ran a changed-diff credential-shape scan. The first scan intentionally matched documented placeholder text (`CRON_SECRET=<...>`); a refined scan found no real credential-shaped values.

## Verification Result

- `npm.cmd test -- tests/unit/refresh.test.ts`: passed, 6 tests.
- `npm.cmd run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm.cmd run lint`: passed.
- `npm.cmd test`: passed, 8 files and 59 tests.
- `npm.cmd run build`: passed and generated all current app/API routes.
- Workflow content check: passed. The scheduled refresh still sends `Authorization: Bearer ${CRON_SECRET}` and now calls `/api/cron/refresh?force=1&persist=required`.
- `sources validate --format json`: passed. POE2Scout returned ok with 12 sample items; poe2db returned ok; poe.ninja remained degraded with HTTP 400 validation errors; reference-only sources remained degraded/disabled as expected.
- `db migrate --dry-run --local --format json`: passed with target `local`, env var `POT_LOCAL_DATABASE_URL`, `configured=false`, and `connectionRequired=false`.
- `data refresh --dry-run --format json`: passed with `dryRun=true`, `localCacheWritten=false`, `postgresWritten=false`, 1079 assets/snapshots, 1400 exchange pairs, 7307 item-history rows, 7307 daily market stats, 30 raw samples, and latest snapshot hash `cbc670394d4a04dc5b4c899e4ad8bf32623ab800c4a1e02e6c12503d5d32927d`.
- `data audit --remote --local --format json`: passed. Both targets were present and both reported `not_configured` in the current local environment.
- `sync status --remote --local --format json`: passed with both `remote` and `local` target blocks.
- `git diff --check`: passed.

## Strategy Test Result

Existing strategy coverage passed in the full suite. No strategy-ranking or route-generation code changed.

## UI / Browser Verification

No UI rendering code changed. `npm.cmd run build` passed. Production deployment should verify API/page health after push.

## Known Risks

- The scheduled GitHub Actions refresh will fail until the Vercel project has a working `DATABASE_URL`. This is intentional and exposes the remaining Phase 1 credential/configuration gap.
- Manual cache refreshes that do not pass `persist=required` can still refresh the app cache without proving cloud warehouse persistence.
- A real cron run with `persist=required` still needs repository secrets `CRON_SECRET` and `REFRESH_URL` plus Vercel production `CRON_SECRET` and `DATABASE_URL`.

## Next Checkpoint

Configure Vercel production `DATABASE_URL`, run the scheduled or manual cron endpoint with `persist=required`, then verify `data audit --remote --local` reports matching row counts, latest snapshot hour, and latest snapshot hash.

## Commit Hash

Implementation commit: `3138030621862d47b0ca816fe9e42836660ea8d4`

## Git Tag

`phase-1-required-cron-persistence`
