# Checkpoint: Phase 0 Deploy Smoke CSV Evidence

- checkpoint name: phase-0-deploy-smoke-csv-evidence
- phase: Phase 0 - Repo, Git, checkpoint, and baseline verification
- created at: 2026-06-22T12:39:11+08:00
- implementation commit: same checkpoint commit
- git tag: phase-0-deploy-smoke-csv-evidence

## Objective

Make production smoke checks easier to capture as spreadsheet-safe deployment evidence after each push.

## Completed Work

- Added CSV output for `npm run cli -- deploy smoke`.
- Added CSV output for the optional `--refresh-cache` preflight result.
- Included endpoint checks, production ingestion evidence, source status, Phase 1 blockers, action items, notes, and the deployment smoke manual boundary in CSV rows.
- Wired `deploy smoke --format csv` through the CLI usage and output branch.
- Documented production smoke CSV handoff usage in deployment guidance.
- Added unit coverage for production smoke CSV output, cache-refresh CSV output, and CLI help text.

## Changed Files

- `src/lib/ingestion/productionSmoke.ts`
- `src/cli/index.ts`
- `tests/unit/productionSmoke.test.ts`
- `tests/unit/cli.test.ts`
- `docs/deployment.md`
- `docs/checkpoints/phase-0-deploy-smoke-csv-evidence.md`

## Database Migrations

- None.
- No Postgres writes were performed.
- Docker/Compose was not started.

## Commands Run

```powershell
npm.cmd test -- --run tests/unit/productionSmoke.test.ts tests/unit/cli.test.ts
npm.cmd --silent run cli -- deploy smoke --url https://pot-puce-seven.vercel.app --timeout-ms 8000 --retry-count 0 --format csv
npm.cmd --silent run cli -- deploy smoke --url https://pot-puce-seven.vercel.app --refresh-cache --format csv
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --include-unit-tests --format json
```

## Verification Result

- Focused production smoke/CLI tests passed: 2 files, 68 tests.
- `deploy smoke --format csv` exited 0 and emitted CSV rows for every endpoint probe plus Phase 1 blocker rows.
- The live smoke run against `https://pot-puce-seven.vercel.app` reported endpoint failures from local 8-second request aborts and `production ingestion status unavailable`.
- `deploy smoke --refresh-cache --format csv` exited 1 before any refresh request because `CRON_SECRET` or `POE2ARB_REFRESH_SECRET` is not configured in the local command environment; it still emitted CSV evidence.
- Typecheck passed.
- Lint passed with zero warnings.
- Full unit suite passed: 33 files, 390 tests.
- Production build passed.
- Local Phase 1 verifier exited 0 and reported `pass=25`, `warning=1`, `blocked=1`.
- The remaining verifier warning is local Docker/Compose availability.
- The remaining verifier block is local warehouse sync because `POT_LOCAL_DATABASE_URL` is not configured.

## CSV Surface Result

`npm run cli -- deploy smoke --format csv` emits rows grouped by:

- `summary`
- `endpoint`
- `ingestion`
- `source`
- `blocker`
- `action_item`
- `note`

`npm run cli -- deploy smoke --refresh-cache --format csv` also emits `cache_refresh` rows before the smoke rows when a refresh secret is configured, or a cache-refresh failure CSV when the secret is absent.

Each row includes:

- row type and section,
- smoke or refresh metric name and value,
- endpoint method, path, expected status, actual status, content type, and duration,
- Phase 1 action items and notes,
- error and body preview fields for failures,
- a deployment smoke evidence boundary.

## Deployment Status

- Commit push should still trigger the GitHub Actions `Deploy to Vercel` workflow.
- The deployment workflow is expected to fail before deployment until repository secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` are configured.
- The live production smoke check currently cannot prove endpoint readiness from this local shell because endpoint requests abort at the configured 8-second timeout.
- Vercel project `pot` remains `live=false` until deployment credentials or local CLI connectivity are restored.

## Known Risks

- This checkpoint is an operational evidence export improvement only; it does not configure Vercel deployment secrets, `DATABASE_URL`, or scheduler secrets.
- `--refresh-cache --format csv` can only send the refresh request when `CRON_SECRET` or `POE2ARB_REFRESH_SECRET` is configured in the local command environment.
- Successful production deployment still requires the missing Vercel repository secrets or a working authenticated Vercel CLI path.

## Next Checkpoint

- Restore the Vercel deployment secrets so pushed commits can produce current production deployments, or continue strengthening deployment and Phase 1 evidence while credentials are unavailable.
