# Checkpoint: phase-1-deploy-env-offline-audit

## Phase

Phase 1: Postgres Data Foundation

## Objective

Make `deploy env` useful even when no production URL has been configured locally yet, so deployment recovery can still produce GitHub and local Vercel configuration evidence.

## Completed Work

- Changed `deploy env` to emit an offline deployment environment audit when `--url`, `POT_PRODUCTION_URL`, and `REFRESH_URL` are all absent.
- Preserved live `/api/ingestion` probing when a production URL is available.
- Kept `--strict` behavior: strict mode still exits non-zero when the generated audit has blockers.
- Documented the offline audit behavior in `docs/deployment.md`.

## Changed Files

- `src/cli/index.ts`
- `docs/deployment.md`
- `docs/checkpoints/phase-1-deploy-env-offline-audit.md`

## Database Migrations

None.

## Commands Run

```bash
npm.cmd run typecheck
npm.cmd --silent run cli -- deploy env --repo MyiZzz/POT --include-failure-log --format csv
npm.cmd --silent run cli -- deploy env --repo MyiZzz/POT --include-failure-log --strict --format json
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

## Verification Result

- Typecheck passed with `next typegen && tsc --noEmit`.
- `deploy env` without `--url`, `POT_PRODUCTION_URL`, or `REFRESH_URL` returned a CSV deployment environment audit instead of exiting early.
- The offline audit used `baseUrl: not configured`, marked production runtime evidence unavailable, preserved local Vercel project and cron config evidence, and included latest failed Deploy to Vercel run `27984419139`.
- The offline audit classified the deploy workflow failure as `missing_vercel_deploy_secrets`.
- `deploy env --strict` returned non-zero while still printing JSON evidence with `ok: false`.
- Lint passed with `eslint . --max-warnings=0`.
- Full test suite passed: 33 files, 397 tests.
- Production build passed and generated all current app and API routes.

## Strategy Test Result

Not applicable. This checkpoint changes deployment environment evidence generation only.

## UI/Browser Verification

Not applicable. No UI route changed.

## Known Risks

- Offline audit cannot prove production `/api/ingestion` runtime state; it records that evidence as unavailable until a production URL is configured.
- This does not create GitHub repository secrets, configure `DATABASE_URL`, or restore the Vercel project live state.

## Next Checkpoint

After production URL and GitHub deploy secrets are configured, rerun `deploy env --include-failure-log --strict` and verify the workflow reaches Vercel build/deploy.

## Commit Hash

Code checkpoint commit: `f44ad25e9652b4f9601deb6866f72cea6e419a16`

## Git Tag

`phase-1-deploy-env-offline-audit`
