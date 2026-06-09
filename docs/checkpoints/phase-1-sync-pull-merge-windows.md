# Checkpoint: phase-1-sync-pull-merge-windows

## Phase

Phase 1: Postgres Data Foundation

## Objective

Add a safe `sync pull --write --merge` workflow so pulled warehouse windows can be merged into the existing local cache instead of replacing it outright.

## Completed Work

- Added `--merge` support to `sync pull`.
- Preserved existing replacement behavior for plain `sync pull --write`.
- Added `mergePulledMarketState` to merge pulled warehouse state into local cache state.
- Merged market snapshots and exchange pairs by source, league, realm, asset ids, and hourly snapshot key.
- Merged snapshot history points by history timestamp.
- Merged raw samples by source, captured time, endpoint, and excerpt.
- Merged source health by source id, keeping the newest `lastCheckedAt`.
- Rebuilt recipe rules from merged snapshots while preserving existing local and pulled rules.
- Added `writeMode` and `mergedAudit` fields to successful sync pull write results.
- Updated CLI Markdown output to show write mode and merged-cache audit.
- Added tests for missing-window merge, duplicate-hour de-duplication, and `runSyncPull` merged writes.

## Changed Files

- `src/lib/db/syncPull.ts`
- `src/cli/index.ts`
- `tests/unit/db.test.ts`

## Database Migrations

No migration. This checkpoint improves local cache reconstruction behavior for existing warehouse pull results.

## Commands Run

```bash
npm.cmd test -- tests/unit/db.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- sync pull --from remote --write --merge --format json
npm.cmd --silent run cli -- data audit --remote --local --format json
npm.cmd --silent run cli -- data refresh --dry-run --format json
git diff --check
git diff -U0 | Select-String -Pattern 'PASSWORD|PRIVATE KEY|BEGIN RSA|BEGIN OPENSSH|TOKEN|SECRET' -CaseSensitive
```

## Verification Result

- Targeted DB tests passed: 1 file, 35 tests.
- Full test suite passed: 9 files, 93 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `eslint . --max-warnings=0`.
- Production build passed and generated all current app and API routes.
- `sync pull --from remote --write --merge --format json` still stopped safely before any write because `DATABASE_URL` is not configured, returning structured JSON with `ok: false`, `source: "remote"`, `wrote: false`, and `errorMessage: "DATABASE_URL is not configured."`
- `git diff --check` passed with only CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values.

## Data Verification

- `data audit --remote --local --format json` reported local cache counts: 1080 assets, 1080 market snapshots, 1400 exchange pairs, 7522 item history rows, 7522 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T19:00:00.000Z`, and latest snapshot hash `8c0feb8a8015a8d822ca2eb919e8acd42b92b5cbf84357c5ce6ca64ff6601e62`.
- Remote warehouse comparison remains `not_configured` because `DATABASE_URL` is not configured.
- Local warehouse comparison remains `not_configured` because `POT_LOCAL_DATABASE_URL` is not configured.
- `data refresh --dry-run --format json` reported `dryRun: true`, `localCacheWritten: false`, `postgresWritten: false`, 1080 assets, 1080 market snapshots, 1400 exchange pairs, 7522 item history rows, 7522 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T21:00:00.000Z`, and latest snapshot hash `a6a544aa7e06c31c62bb94156755b02ad4e96e04f106d55314551bc28f822755`.
- The dry-run source status was live-source dependent; it reported POE2Scout `degraded`, poe.ninja `degraded`, and poe2db `degraded` during this checkpoint.

## Production Deployment Verification

- `npm.cmd exec --package vercel@54.9.1 -- vercel deploy --prod --yes` passed.
- Vercel deployment `dpl_7Xq2jH6y2vXoGhmMV6YQLwheaUj5` reached `READY` for commit `3a526d93f27b8624ab32a534eba860ebf76cee21`.
- Production alias `https://pot-puce-seven.vercel.app` points to `https://pot-17qswu9hl-weiliangzeng03-9504s-projects.vercel.app`.
- `https://pot-puce-seven.vercel.app/api/ingestion` returned HTTP 200 and preserved the current readiness state: database not configured, cron schedule `0 0 * * *`, target schedule `0 * * * *`, and missing requirements `DATABASE_URL` plus `Vercel Pro plan for hourly cron`.
- `https://pot-puce-seven.vercel.app/api/cron/refresh` without an authorization secret returned HTTP 401 with `Unauthorized refresh secret.`
- Vercel runtime logs for the production deployment showed no `error` or `fatal` logs in the 30 minute window checked after deployment.

## Known Risks

- Live merge-write verification still requires `DATABASE_URL` or `POT_LOCAL_DATABASE_URL`.
- The merge path is tested with fixture states but has not been run against a real cloud Postgres pull because the authoritative database URL is not configured.
- This does not satisfy the Phase 1 hourly cron requirement while the connected Vercel plan only accepts daily cron.

## Next Checkpoint

Configure `DATABASE_URL`, run migrations, then verify `sync pull --from remote --write --merge --format json` merges a real pulled window into the local cache and reports `mergedAudit`.

## Commit Hash

`8a982735330976f8bc2882794699a241df8e67dc`

## Git Tag

`phase-1-sync-pull-merge-windows-prod`
