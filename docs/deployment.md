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

## Cron

The cron endpoint is:

```text
GET /api/cron/refresh
```

Vercel Cron sends `Authorization: Bearer $CRON_SECRET` automatically when `CRON_SECRET` is configured. The endpoint refreshes market data, recomputes dry-run strategies, updates the backtest cache, and never executes trades.

Hourly cron is configured in `vercel.json`:

```json
{
  "crons": [
    {
      "path": "/api/cron/refresh",
      "schedule": "0 * * * *"
    }
  ]
}
```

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
