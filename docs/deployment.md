# Deployment

The Web app is Vercel-buildable with local file fallback and Vercel Blob persistence.

## Environment Variables

```text
POE2ARB_STORAGE=blob
POE2ARB_USER_AGENT=POT-Scanner/0.1 contact:https://github.com/MyiZzz/POT
CRON_SECRET=<random secret for Vercel Cron>
BLOB_READ_WRITE_TOKEN=<Vercel Blob read/write token>
```

`POE2ARB_USER_AGENT` should identify the app for sustained public API calls. Do not put POESESSID, account cookies, OAuth secrets, or private game data in this project.

## Hourly Refresh

The cron endpoint is:

```text
GET /api/cron/refresh
```

The endpoint requires `Authorization: Bearer $CRON_SECRET`. It refreshes market data, recomputes dry-run strategies, updates the backtest cache, and never executes trades.

This repository uses GitHub Actions for hourly scheduling because Vercel Hobby accounts are limited to daily Vercel Cron runs. Configure these GitHub repository secrets:

```text
CRON_SECRET=<same value as the Vercel production CRON_SECRET>
REFRESH_URL=<production Vercel URL, for example https://pot.vercel.app>
```

If the Vercel project is upgraded to Pro, the same endpoint can be moved back to Vercel Cron with an hourly `0 * * * *` schedule.

## Persistence

Local development uses JSON files under `data/`. Production should set `POE2ARB_STORAGE=blob` and connect a Vercel Blob store so refresh results persist across serverless invocations. The cache keys are private blobs under `pot-cache/*.json`.

## Build

```bash
npm install
npm run typecheck
npm run lint
npm test
npm run build
```
