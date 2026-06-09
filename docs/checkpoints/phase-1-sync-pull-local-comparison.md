# Checkpoint: phase-1-sync-pull-local-comparison

## Phase

Phase 1: Postgres Data Foundation

## Objective

Strengthen `sync pull` as a local/remote sync workflow by comparing the pulled warehouse state against the existing local cache before any optional local write.

## Completed Work

- Added `SyncPullComparison` to `runSyncPull` results.
- Added `localBeforeAudit` so `sync pull` can report the local cache state observed before `--write`.
- Added latest snapshot hour delta, latest snapshot hash comparison, and row-count deltas for market snapshots, exchange pairs, item history, daily stats, and raw samples.
- Classified comparisons as `in_sync`, `pulled_ahead`, `local_ahead`, `row_count_delta`, or `snapshot_mismatch`.
- Kept successful pulls non-blocking when the local cache cannot be loaded, while surfacing `comparisonErrorMessage`.
- Updated CLI Markdown output to show local-before, pulled audit, and comparison sections.
- Added unit coverage for in-sync pull comparisons, pulled-ahead comparisons, unavailable local cache comparison, row-count deltas, and hash mismatches.

## Changed Files

- `src/lib/db/syncPull.ts`
- `src/cli/index.ts`
- `tests/unit/db.test.ts`

## Database Migrations

No migration. This checkpoint only improves sync pull comparison and reporting around existing local cache and Postgres pull structures.

## Commands Run

```bash
npm.cmd test -- tests/unit/db.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- data audit --remote --local --format json
npm.cmd --silent run cli -- data refresh --dry-run --format json
npm.cmd --silent run cli -- sync pull --from remote --format json
git diff --check
git diff -U0 | Select-String -Pattern 'PASSWORD|PRIVATE KEY|BEGIN RSA|BEGIN OPENSSH|TOKEN|SECRET' -CaseSensitive
```

## Verification Result

- Targeted DB tests passed: 1 file, 33 tests.
- Full test suite passed: 9 files, 91 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `eslint . --max-warnings=0`.
- Production build passed and generated all current app and API routes.
- `sync pull --from remote --format json` still returned structured JSON with `ok: false`, `source: "remote"`, `wrote: false`, and `errorMessage: "DATABASE_URL is not configured."`
- `sync pull --from remote --format json` correctly exited with code 1 because the pull could not start without `DATABASE_URL`.
- `git diff --check` passed with only CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values.

## Data Verification

- `data audit --remote --local --format json` reported local cache counts: 1080 assets, 1080 market snapshots, 1400 exchange pairs, 7522 item history rows, 7522 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T19:00:00.000Z`, and latest snapshot hash `8c0feb8a8015a8d822ca2eb919e8acd42b92b5cbf84357c5ce6ca64ff6601e62`.
- Remote warehouse comparison remains `not_configured` because `DATABASE_URL` is not configured.
- Local warehouse comparison remains `not_configured` because `POT_LOCAL_DATABASE_URL` is not configured.
- `data refresh --dry-run --format json` reported `dryRun: true`, `localCacheWritten: false`, `postgresWritten: false`, 1080 assets, 1080 market snapshots, 1400 exchange pairs, 7522 item history rows, 7522 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T20:00:00.000Z`, and latest snapshot hash `4ea0d5d79feec9248a307c6e25ebb996b994b143bca3313b3260fe4a4ee520bd`.

## Production Deployment Verification

- `npm.cmd exec --package vercel@54.9.1 -- vercel deploy --prod --yes` passed.
- Vercel deployment `dpl_2GyuAvFmiQ5j6UphPi7cAvgKGhfQ` reached `READY` for commit `c8f6d6c1df4da3149f48a7e1907a26cc8ab6e909`.
- Production alias `https://pot-puce-seven.vercel.app` points to `https://pot-3csogpf9h-weiliangzeng03-9504s-projects.vercel.app`.
- `https://pot-puce-seven.vercel.app/api/ingestion` returned HTTP 200 and preserved the current readiness state: database not configured, cron schedule `0 0 * * *`, target schedule `0 * * * *`, and missing requirements `DATABASE_URL` plus `Vercel Pro plan for hourly cron`.
- `https://pot-puce-seven.vercel.app/api/cron/refresh` without an authorization secret returned HTTP 401 with `Unauthorized refresh secret.`
- Vercel runtime logs for the production deployment showed no `error` or `fatal` logs in the 30 minute window checked after deployment.

## Known Risks

- Live `sync pull` comparison still requires `DATABASE_URL` or `POT_LOCAL_DATABASE_URL` to be configured.
- This does not configure cloud/local Postgres or prove a real remote-to-local write.
- This does not satisfy the Phase 1 hourly cron requirement while the connected Vercel plan only accepts daily cron.

## Next Checkpoint

Configure `DATABASE_URL`, run migrations, then verify `sync pull --from remote --write --format json` reports a real local-before/pulled comparison and writes the local cache from cloud Postgres.

## Commit Hash

`b80ae4feae8697c862c2d434fa099def9c26668e`

## Git Tag

`phase-1-sync-pull-local-comparison-prod`
