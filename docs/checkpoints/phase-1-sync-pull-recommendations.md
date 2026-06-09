# Checkpoint: phase-1-sync-pull-recommendations

## Phase

Phase 1: Postgres Data Foundation

## Objective

Make `sync pull` safer to operate after Postgres is configured by turning local-versus-pulled audit deltas into explicit recommendations before any local cache write.

## Completed Work

- Added machine-readable sync pull recommendation fields to `SyncPullComparison`.
- Added `recommendedAction` values for `none`, `merge`, `skip`, and `investigate`.
- Added `recommendedWriteMode` so read-only sync pull output can tell operators when `--write --merge` is the safe write mode.
- Added a human-readable `recommendation` string to explain why a write should be skipped, merged, or investigated.
- Printed the recommendation block in CLI Markdown output.
- Updated README and deployment documentation to tell operators to run read-only `sync pull` first and follow the recommendation before writing.
- Added unit coverage for in-sync, pulled-ahead, local-ahead, row-count-delta, and snapshot-mismatch recommendations.

## Changed Files

- `README.md`
- `docs/deployment.md`
- `src/cli/index.ts`
- `src/lib/db/syncPull.ts`
- `tests/unit/db.test.ts`

## Database Migrations

None. This checkpoint only changes sync pull comparison metadata and operator documentation.

## Commands Run

```bash
npm.cmd test -- tests/unit/db.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- sync pull --from remote --format json
npm.cmd --silent run cli -- data audit --remote --local --format json
npm.cmd --silent run cli -- data refresh --dry-run --format json
git diff --check
git diff -U0 -- src README.md docs\deployment.md tests | Select-String -Pattern 'postgres(?:ql)?://[^.\s]|PASSWORD=|TOKEN=|SECRET=|PRIVATE KEY|BEGIN RSA|BEGIN OPENSSH' -CaseSensitive
```

## Verification Result

- `npm.cmd test -- tests/unit/db.test.ts`: passed, 1 file and 35 tests.
- `npm.cmd run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm.cmd run lint`: passed with `eslint . --max-warnings=0`.
- `npm.cmd test`: passed, 9 files and 93 tests.
- `npm.cmd run build`: passed and generated all current app and API routes, including `/api/ingestion`, `/api/cron/refresh`, `/sources`, `/scanner`, `/market`, `/quant`, and `/backtest`.
- `sync pull --from remote --format json`: exited 1 as the expected safe no-credential failure with `ok: false`, `source: "remote"`, `wrote: false`, and `errorMessage: "DATABASE_URL is not configured."`
- `git diff --check`: passed with only Windows LF-to-CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values in the implementation diff.

## Data Verification

- `data audit --remote --local --format json` reported local cache counts: 1080 assets, 1080 market snapshots, 1400 exchange pairs, 7522 item history rows, 7522 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T19:00:00.000Z`, and latest snapshot hash `8c0feb8a8015a8d822ca2eb919e8acd42b92b5cbf84357c5ce6ca64ff6601e62`.
- Remote warehouse comparison remains `not_configured` because `DATABASE_URL` is not configured.
- Local warehouse comparison remains `not_configured` because `POT_LOCAL_DATABASE_URL` is not configured.
- `data refresh --dry-run --format json` reported `dryRun: true`, `localCacheWritten: false`, `postgresWritten: false`, 1080 assets, 1080 market snapshots, 1400 exchange pairs, 7522 item history rows, 7522 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T21:00:00.000Z`, and latest snapshot hash `5e5c6cb7a7a229367a0c896ef5c06a5674340887418b545f91956d6668120cd7`.
- The dry-run source status was live-source dependent; it reported POE2Scout `degraded`, poe.ninja `degraded`, and poe2db `ok`.

## Strategy Test Result

Not strategy-specific. Existing strategy, dashboard, market browser, quant, refresh, source, and Vercel config tests passed as part of the full suite.

## UI / Browser Verification

No UI change. `npm.cmd run build` verified the app and API route graph compiles.

## Production Deployment Verification

- `git push origin main`: passed and pushed `main` from `841b684` to `9f02586`.
- `npm.cmd exec --package vercel@54.9.1 -- vercel deploy --prod --yes`: passed.
- Vercel deployment `dpl_4dUrK9p7K3VPXpwShKh1xr6zRPvM` reached `READY` for commit `9f02586c742fd7427a618618d4352256c5be1bb2`.
- Production deployment URL: `https://pot-ofqtsapdm-weiliangzeng03-9504s-projects.vercel.app`.
- Production alias: `https://pot-puce-seven.vercel.app`.
- `https://pot-puce-seven.vercel.app/api/ingestion` returned HTTP 200 and preserved the expected readiness state: database not configured, cron schedule `0 0 * * *`, target schedule `0 * * * *`, `scheduleMatchesTarget: false`, and missing requirements `DATABASE_URL` plus `Vercel Pro plan for hourly cron`.
- The production ingestion response confirmed cron is secret-protected with `secretConfigured: true`.
- `https://pot-puce-seven.vercel.app/api/cron/refresh` without an authorization secret returned HTTP 401 with `Unauthorized refresh secret.`
- Vercel runtime logs for `dpl_4dUrK9p7K3VPXpwShKh1xr6zRPvM` showed no `error` or `fatal` logs in the 30 minute window from `2026-06-09T20:54:13.522Z` to `2026-06-09T21:24:13.522Z`.

## Known Risks

- Live recommendation output with a real warehouse pull remains unverified because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.
- The recommendation does not write or migrate data by itself; it only makes the existing read-only comparison actionable.
- Cloud Postgres, local Postgres, and hourly production ingestion remain blocked by missing database connection strings and the current Vercel Hobby cron limit.

## Next Checkpoint

After `DATABASE_URL` or `POT_LOCAL_DATABASE_URL` is configured, run `sync pull --from remote --format markdown` against a live warehouse, verify the recommendation, then run `sync pull --from remote --write --merge` only when the recommendation is `merge`.

## Commit Hash

Implementation commit: `fb687c556e89524d52d3329102e3be0411acf6eb`

## Git Tag

`phase-1-sync-pull-recommendations-prod`
