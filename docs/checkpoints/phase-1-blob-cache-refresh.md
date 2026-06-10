# Checkpoint: phase-1-blob-cache-refresh

## Phase

Phase 1: Postgres Data Foundation

## Objective

Refresh the production-visible fallback market cache and latest strategy cache through the configured Vercel Blob storage path while Postgres persistence remains blocked by missing database credentials.

## Completed Work

- Confirmed `data/*.json` files are ignored local fallback files and are not tracked in Git.
- Confirmed `.env.local` configures the Blob storage path through `BLOB_READ_WRITE_TOKEN`.
- Refreshed the Blob-backed market cache with current POE2Scout, poe.ninja, and poe2db data.
- Refreshed the Blob-backed latest strategy cache with a top-20 dry-run scan.
- Verified production `/api/ingestion` reads the refreshed cache as fresh.

## Changed Files

- `docs/checkpoints/phase-1-blob-cache-refresh.md`

## Runtime Data Updated

- Vercel Blob `pot-cache/market-state.json`
- Vercel Blob `pot-cache/latest-strategies.json`

## Database Migrations

None. This checkpoint updates Blob fallback cache data only; Postgres persistence remains unavailable until `DATABASE_URL` is configured.

## Commands Run

```bash
npm.cmd --silent run cli -- data refresh --format markdown
npm.cmd --silent run cli -- scan --dry-run --top 20 --format json
npm.cmd --silent run cli -- phase verify --include-unit-tests --format json
curl.exe -fsSL https://pot-puce-seven.vercel.app/api/ingestion
```

## Verification Result

- Phase verifier improved from 9 pass, 1 warning, 3 blocked to 10 pass, 0 warning, 3 blocked.
- `local_cache_freshness` passed with status `fresh`, age 15 minutes, target 60 minutes.
- Production `/api/ingestion` returned `cache.freshness.status: fresh`.
- Production `/api/ingestion` returned `strategies.latestCount: 20`.

## Data Verification

- Refreshed cache snapshot hour: `2026-06-10T03:00:00.000Z`.
- Refreshed production cache reported 1129 market snapshots, 3106 exchange pairs, and 20 latest strategies.
- Phase verifier dry-run reported 1129 assets, 1129 market snapshots, 3106 exchange pairs, 7258 item history rows, 7258 daily market stats rows, and 29 raw samples.
- Latest Phase verifier dry-run hash was `35986859601cf3ccfe03f36ca3ae5108b0e9786bd5f90012f485bfb36cbabbd6`.
- Refreshed saved cache hash was `ac6a9705b787a438768e871098186890a9d2189410f36b8f404fda498057ded9`.

## Strategy Test Result

- Latest strategy cache was regenerated with `npm.cmd --silent run cli -- scan --dry-run --top 20 --format json`.
- Production ingestion status reported 20 latest cached strategies.

## UI / Browser Verification

No UI change. Production API verification proves the dashboard/scanner data source now sees a fresh fallback cache.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- Blob fallback cache is still a bridge, not the authoritative warehouse required by the goal.
- Live full warehouse persistence remains blocked until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.
- Hourly Vercel Cron remains blocked by the current deployed cron schedule and plan capability unless the GitHub Actions hourly fallback remains configured.

## Next Checkpoint

Continue Phase 1 by connecting real Postgres credentials, applying migrations, and verifying local/remote sync against the refreshed full-market cache.

## Commit Hash

Recorded by the git commit and production tag for this checkpoint.

## Git Tag

`phase-1-blob-cache-refresh-prod`
