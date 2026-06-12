# Checkpoint: phase-1-deploy-smoke-cache-refresh

## Phase

Phase 1: production ingestion readiness and deployment verification.

## Objective

Allow the production smoke command to refresh the protected production UI cache before verification when a local refresh secret is configured, reducing false Phase 1 blockers from stale cache after deployments.

## Completed Work

- Added `runProductionCacheRefresh()` for the protected cron refresh path.
- Added `deploy smoke --refresh-cache` to call `/api/cron/refresh?force=1&persist=disabled` before running endpoint smoke checks.
- Kept default `deploy smoke` read-only and unchanged unless `--refresh-cache` is explicitly requested.
- Ensured missing refresh secrets fail before any network request.
- Ensured refresh secrets are sent only as an Authorization header and are not printed in CLI output.
- Updated README and deployment documentation.

## Changed Files

- `README.md`
- `docs/checkpoints/phase-1-deploy-smoke-cache-refresh.md`
- `docs/deployment.md`
- `src/cli/index.ts`
- `src/lib/ingestion/productionSmoke.ts`
- `tests/unit/productionSmoke.test.ts`

## Database Migrations

None.

This checkpoint only adds a protected operational refresh step for deployment smoke verification. It does not write Postgres rows unless the production cron route itself is later called with a different persistence mode.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/productionSmoke.test.ts tests/unit/cli.test.ts
npm.cmd --silent run cli -- deploy smoke --url https://pot-puce-seven.vercel.app --refresh-cache --format markdown
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
```

## Verification Result

- Targeted production smoke and CLI tests passed: 2 files, 13 tests.
- `deploy smoke --refresh-cache` without a local refresh secret failed safely before any network request with `status: not sent`.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 19 files, 198 tests.
- Production build passed and generated the expected app/API route graph.

## Data Verification

- `--refresh-cache` should call the protected cron path with `force=1&persist=disabled`.
- Missing `CRON_SECRET` / `POE2ARB_REFRESH_SECRET` should fail before a network request.
- Refresh output must not print the secret.

## Strategy Test Result

Not a strategy-ranking change. Existing strategy tests must pass as part of the full suite.

## UI / Browser Verification

No browser UI changed. `npm.cmd --silent run build` verifies the app and API route graph compiles.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- This only refreshes the file/Blob UI cache with `persist=disabled`; Phase 1 still requires `DATABASE_URL`, migrations, and sync verification for authoritative warehouse completion.
- Local use of `--refresh-cache` requires a matching production refresh secret.

## Next Checkpoint

Deploy the pre-smoke cache refresh support, then run normal production smoke and Phase verifier. Use `--refresh-cache` only after a refresh secret is available in local or CI environment.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-deploy-smoke-cache-refresh-prod`
