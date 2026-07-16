# Deployment

The Web app is Vercel-buildable with local file fallback and Vercel Blob persistence.

## Environment Variables

```text
POE2ARB_STORAGE=blob
POE2ARB_USER_AGENT=POT-Scanner/0.1 contact:https://github.com/MyiZzz/POT
CRON_SECRET=<random secret for Vercel Cron>
POE2ARB_REFRESH_SECRET=<optional alternate refresh secret>
BLOB_READ_WRITE_TOKEN=<Vercel Blob read/write token>
DATABASE_URL=<Postgres or Neon connection string for Phase 1 warehouse>
POT_LOCAL_DATABASE_URL=<optional local Postgres research replica>
POT_PG_POOL_MAX=3
REFRESH_URL=<GitHub Actions production URL secret, for example https://pot.vercel.app>
REQUIRE_POSTGRES_REFRESH=false
POT_PRODUCTION_URL=<optional production URL for local deploy smoke checks>
VERCEL_TOKEN=<GitHub Actions deployment secret; not a Vercel runtime variable>
VERCEL_ORG_ID=<GitHub Actions deployment variable; same value as .vercel/project.json orgId>
VERCEL_PROJECT_ID=<GitHub Actions deployment variable; same value as .vercel/project.json projectId>
```

`POE2ARB_USER_AGENT` should identify the app for sustained public API calls. Do not put POESESSID, account cookies, OAuth secrets, or private game data in this project.
`DATABASE_URL` is the production/cloud authority. `POT_LOCAL_DATABASE_URL` is only used when a CLI command is explicitly run with `--local` or `--db-target local`.
`POT_PRODUCTION_URL` is an optional local CLI convenience for `deploy smoke`, `deploy env`, and full `phase verify`; it is not a required Vercel runtime variable and should not contain credentials. If it is absent, those commands fall back to the non-secret `REFRESH_URL` used by the scheduler.
Use either `CRON_SECRET` or `POE2ARB_REFRESH_SECRET` for the protected refresh endpoints; keep the same value in any external scheduler that calls `/api/cron/refresh`.
`VERCEL_TOKEN` is a GitHub Actions repository secret for the production deploy workflow. `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` are non-token GitHub Actions repository variables; the workflow also accepts them as legacy repository secrets. Do not configure any of these as public client variables, commit them to the repository, or print token values in logs.

## Production Deployment

The repository includes `.github/workflows/deploy-vercel.yml` as a production deployment fallback for cases where the Vercel Git integration does not create deployments from `main` pushes. Its Vercel preflight and CLI steps are manual-only while Vercel quota is unavailable. Pushes to `main` still run the local verification steps, but they do not call Vercel or create a deployment; use `workflow_dispatch` only after the Vercel project can accept a deployment. Configure this GitHub repository secret and the two non-secret repository variables:

```text
VERCEL_TOKEN=<Vercel access token with permission to deploy the project>
VERCEL_ORG_ID=<orgId from .vercel/project.json>
VERCEL_PROJECT_ID=<projectId from .vercel/project.json>
```

The read-only deployment environment audit surfaces the linked `orgId` and `projectId` from `.vercel/project.json`, so the two id variables can be set without guessing:

```bash
gh variable set VERCEL_ORG_ID --body "<orgId from .vercel/project.json>"
gh variable set VERCEL_PROJECT_ID --body "<projectId from .vercel/project.json>"
gh secret set VERCEL_TOKEN --body "<Vercel access token>"
```

Do not paste the Vercel access token into checkpoint docs, logs, or CLI arguments that will be committed.

Both `main` pushes and manual `workflow_dispatch` runs check out the repository, install dependencies, and complete the local application verification. Only a manual run continues to the deployment configuration check. If any value is missing, it prints the missing names, writes a GitHub step summary, fails the job, and exits before any Vercel CLI command. When all three are present, the manual run executes:

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npm exec --yes --package vercel@54.14.5 -- vercel pull --yes --environment=production --token="$VERCEL_TOKEN"
npm exec --yes --package vercel@54.14.5 -- vercel build --prod --token="$VERCEL_TOKEN"
npm exec --yes --package vercel@54.14.5 -- vercel deploy --prebuilt --prod --token="$VERCEL_TOKEN"
```

This path avoids relying on a local Vercel CLI login cache. Treat a failed preflight workflow as an account/repository secret configuration task, not as an application build result.

## Hourly Refresh

The cron endpoint is:

```text
GET /api/cron/refresh
```

The endpoint requires `Authorization: Bearer $CRON_SECRET`. It refreshes market data, recomputes dry-run strategies, updates the backtest cache, persists to Postgres when `DATABASE_URL` is configured, and never executes trades.

`GET /api/cron/refresh?persist=required` can be used for a stricter database verification run. It fails if Postgres persistence cannot run.
The `persist=required` mode is strict even when the market cache is already fresh; a request must still prove the Postgres write path before it reports success.
`GET /api/cron/refresh?persist=disabled` refreshes only the file/Blob runtime cache and strategy/backtest cache. Use this for cache freshness while the cloud warehouse is not configured.
When required persistence cannot run because the database URL is missing, the route returns structured 503 JSON with action items instead of an unhandled server error.

`vercel.json` registers the protected refresh route on the hourly `0 * * * *` Vercel Cron schedule required for the Phase 1 production ingestion target. The repository keeps GitHub Actions as a manual scheduler fallback for cache refresh evidence and recovery, but it no longer runs hourly beside Vercel Cron. If Vercel rejects the hourly cron because of project, account, or usage limits, treat that as a deployment availability blocker before re-enabling any external hourly fallback. See [Vercel Cron Jobs usage and pricing](https://vercel.com/docs/cron-jobs/usage-and-pricing) before changing plan assumptions. Configure these GitHub repository secrets:

```text
CRON_SECRET=<same value as the Vercel production CRON_SECRET>
REFRESH_URL=<production Vercel URL, for example https://pot.vercel.app>
```

The manual GitHub Actions refresh first calls `GET /api/cron/refresh?persist=disabled`, so the production UI cache can stay fresh even before the warehouse is configured without forcing another POE2Scout read inside the normal freshness window.
The workflow then calls `GET /api/cron/refresh?persist=required` as warehouse evidence. By default, a non-2xx required-persistence response is printed but does not fail the job while Phase 1 is still missing `DATABASE_URL`.
Set the GitHub repository variable `REQUIRE_POSTGRES_REFRESH=true` once `DATABASE_URL` is configured and migrations are applied. With that variable enabled, the workflow fails unless the required Postgres refresh succeeds.
The workflow prints both cron response bodies, so structured 503 action items from missing required persistence remain visible in GitHub Actions logs.
`REFRESH_URL` is a GitHub Actions repository secret, not a Vercel runtime variable. Set it to the production alias without a trailing slash.

`GET /api/ingestion` and `/sources` expose both the Vercel Cron schedule and the GitHub Actions fallback workflow path, schedule, and required secret names so production scheduler readiness can be audited without exposing secret values.

After each production deployment, run a read-only deployment smoke check:

```bash
npm run cli -- deploy smoke --url https://pot.vercel.app --format markdown
```

When `CRON_SECRET` or `POE2ARB_REFRESH_SECRET` is available in local env, add `--refresh-cache` to first call the protected cron endpoint with `persist=disabled`, then run smoke against the production UI cache:

```bash
npm run cli -- deploy smoke --url https://pot.vercel.app --refresh-cache --format markdown
```

If no refresh secret is configured, `--refresh-cache` exits before making a network request. The secret is only sent as an `Authorization: Bearer` header and is not printed in CLI output.

The smoke check verifies `/`, `/api/sources` JSON/Markdown/CSV, `/api/ingestion`, `/api/ingestion?format=markdown`, `/api/market` JSON/Markdown/CSV, per-asset market JSON/Markdown, per-asset history JSON/Markdown/CSV, `/api/strategies` JSON/Markdown/CSV, strategy detail JSON/Markdown, `/api/backtest?format=markdown`, `/api/backtest/history` JSON/Markdown/CSV, `/api/quant` Markdown/CSV, `/api/quant/backtest` Markdown/CSV, and `/api/strategies/benchmark` Markdown/CSV report exports return expected statuses and content types. The Markdown probes must return `text/markdown` and include their report markers. It also verifies unauthenticated `/api/refresh` and `/api/cron/refresh` return 401. Production smoke includes Phase 1 action items from `/api/ingestion`, so stale cache, cron, database, and sync blockers point to concrete next commands or environment settings. Use `--strict` to fail the command on smoke failures. Use `--require-phase-ready` only after `DATABASE_URL`, migrations, sync audit, and scheduler requirements are expected to be complete.
Use `--format csv` when endpoint results, production ingestion evidence, Phase 1 blockers, and action items need to be handed off as spreadsheet-safe deployment evidence.
The smoke probe runs endpoint checks with bounded concurrency and retries transient endpoint failures twice before marking the deployment failed, which reduces false negatives from serverless cold starts or proxy blips without masking persistent failures.
If a smoke run reports `fetch failed` while Vercel logs show the same endpoints returned 200, rerun with stricter network settings, for example `--concurrency 1 --retry-count 5 --retry-delay-ms 1000`.
If local Node.js cannot reach Vercel directly but the system browser/PowerShell can, pass a proxy explicitly, for example `--proxy http://127.0.0.1:7890`, or set `HTTPS_PROXY` before running the command.
When production smoke reports `production cache stale`, first trigger the `Refresh Market Cache` GitHub Actions workflow manually, or run `npm run cli -- deploy smoke --url https://pot.vercel.app --refresh-cache --format markdown` from an environment that has `CRON_SECRET` or `POE2ARB_REFRESH_SECRET`.
If the `Refresh Market Cache` workflow fails with HTTP 402, restore the Vercel project/account live state before rerunning the scheduler. This is a Vercel availability or billing state problem, not a cache, cron-secret, or Postgres migration result.
To diagnose whether the manual GitHub Actions fallback itself is stale, run:

```bash
npm run cli -- deploy scheduler --repo MyiZzz/POT --workflow refresh-market-cache.yml --include-failure-log --format markdown
```

The scheduler audit reads recent workflow runs through `gh run list`, compares the latest successful run with the near-hourly freshness target, and prints recovery actions without triggering refresh or exposing secret values. Because the workflow is manual, stale scheduler evidence is a recovery signal, not a second automatic hourly scheduler. Add `--include-failure-log` when the latest failed run should be classified from `gh run view --log-failed`, including missing scheduler secrets, Vercel HTTP 402 project/account availability failures, and other refresh HTTP failures. Add `--strict` when a checkpoint should fail if the scheduler is stale.
Use `--format csv` when the scheduler recency result, recent workflow run evidence, action items, and read-only boundary need to be handed off as spreadsheet-safe deployment evidence.

## Persistence

Local development uses JSON files under `data/`. Production should set `POE2ARB_STORAGE=blob` and connect a Vercel Blob store so refresh results persist across serverless invocations. The cache keys are private blobs under `pot-cache/*.json`.

For the long-term warehouse, set `DATABASE_URL` to a Postgres-compatible database such as Neon and run:

```bash
npm run cli -- db status --format markdown
npm run cli -- db migrate
npm run cli -- data refresh --persist-postgres
npm run cli -- data audit --remote --local
npm run cli -- sync pull --from remote --format markdown
npm run cli -- phase verify --include-unit-tests --format markdown
```

If `DATABASE_URL` is absent, `db status` reports the database as unconfigured and the app continues using file/Blob cache. Do not mark Phase 1 cloud storage complete until `db migrate`, remote row counts, latest snapshot hour, latest snapshot hash, and repeated idempotent refreshes have been verified against the actual cloud database.
Use `npm run cli -- db status --format csv` when the warehouse configuration, migration state, action items, and next commands need to be handed off as spreadsheet-safe operational evidence.
Use `npm run cli -- db preflight --format csv` or `npm run cli -- db preflight --local --format csv` before enabling writes when the preflight result, local runtime checks, action items, and next commands need the same tabular handoff.
Use `npm run cli -- db migrate --dry-run --format csv` to capture migration IDs, titles, SQL hashes, and statement counts as review evidence without writing SQL bodies into the handoff.
Use `npm run cli -- phase verify --production-url https://pot.vercel.app --include-unit-tests --include-scheduler --include-env --include-failure-log --format markdown` to include read-only production `/api/ingestion` evidence, GitHub Actions scheduler recency evidence, scheduler failed-log diagnosis, the latest `Deploy to Vercel` workflow run diagnosis, and deployment environment configuration evidence in the Phase 1 report. If `--production-url` is omitted, the verifier falls back to `POT_PRODUCTION_URL` and then the scheduler's non-secret `REFRESH_URL`. This distinguishes local shell environment gaps from the actual Vercel runtime state, including whether the deployed refresh endpoints are secret-protected, whether the manual fallback has recent successful runs or a classified failure, whether the latest deployment workflow failed before reaching Vercel, and whether production `DATABASE_URL` is configured. The production smoke check passes only when the deployment endpoints respond and Phase 1 has no production blockers; otherwise it records the remaining blockers in the verifier output.
If production checks report `Vercel deployment disabled` or a 402 `DEPLOYMENT_DISABLED` response, restore the Vercel project or account live state before rerunning smoke or Phase 1 verification. This is a project/account availability blocker, not a database migration result.
Add `--refresh-cache` when a checkpoint must first update the active file/Blob cache before auditing it. This mode writes the active market cache but still does not write Postgres rows.
Phase verification also includes a bounded backfill preview over the latest UTC day boundary window. The preview proves cached history can reconstruct hourly market snapshots and does not write Postgres rows.
The verifier also records POE2Scout market scope coverage: required category coverage, observed category counts, exchange pairs, item history rows, daily stats, and raw samples. Missing baseline categories are warnings when broad market evidence still exists; missing exchange/history/daily/raw evidence is blocked.
Asset metadata coverage is verified separately from row counts: canonical IDs, source IDs, display/normalized names, categories, metadata JSON, icon URLs, and first/last seen timestamps are recorded before Phase 1 checkpoints.

For a disposable local research replica, start the checked-in local Postgres service and keep it selected with `--local`:

```bash
npm run db:local:config
npm run db:local:up
npm run cli -- db preflight --local
npm run cli -- db status --local
npm run cli -- db migrate --dry-run --local
npm run cli -- db migrate --local
npm run cli -- data refresh --persist-postgres --local
npm run cli -- data audit --local
npm run cli -- phase verify --local-only --refresh-cache --format markdown
```

The local compose service binds Postgres to `127.0.0.1:55432` and is intended only for local development. The project scripts wrap the compose file: run `npm run db:local:config` before startup, then use `npm run db:local:up`, `npm run db:local:ps`, and `npm run db:local:down` for the local service lifecycle. Use the commented sample in `.env.example` for `POT_LOCAL_DATABASE_URL`; do not reuse the local compose credentials for cloud, Vercel, or Neon.

Run `sync pull` without `--write` first. Its local/pulled comparison reports `recommendedAction` and `recommendedWriteMode`; use `--write --merge` when the recommendation is `merge`, and do not replace the local cache when the recommendation is `skip` or `investigate`.

The public operational status endpoint is:

```text
GET /api/ingestion
```

It reports cache counts, latest strategies, backtest cache availability, remote and local warehouse migration/table counts, cron readiness action items, GitHub Actions manual fallback metadata, and remote/local sync action items without exposing database URLs.

Use a read-only deployment environment audit to combine production runtime status, GitHub Actions scheduler evidence, scheduler configuration names, and the latest deployment workflow run:

```bash
npm run cli -- deploy env --url https://pot.vercel.app --repo MyiZzz/POT --include-scheduler --include-failure-log --format markdown
```

The audit reads `/api/ingestion`, GitHub secret names, GitHub variable names, and the latest `Deploy to Vercel` workflow run. With `--include-scheduler`, it also reads the latest `Refresh Market Cache` workflow run and can surface Vercel availability failures such as HTTP 402 `DEPLOYMENT_DISABLED`. If no `--url`, `POT_PRODUCTION_URL`, or `REFRESH_URL` is available, `deploy env` still emits an offline deployment environment audit with GitHub and local Vercel project/config evidence, and marks production runtime ingestion as unavailable. With `--include-failure-log`, it classifies missing `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` from the failed workflow log without printing secret values; `VERCEL_TOKEN` must be a secret while the two id values can be variables or legacy secrets. If local network or proxy access is flaky, pass the same `--proxy`, `--retry-count`, and `--retry-delay-ms` options used for smoke checks. It should report `DATABASE_URL` as the remaining Vercel production blocker until the cloud warehouse is configured and connected.

## Build

```bash
npm install
npm run typecheck
npm run lint
npm test
npm run build
npm run cli -- phase verify --include-unit-tests --format markdown
```
