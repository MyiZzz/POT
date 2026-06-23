# Checkpoint: phase-1-deploy-env-scheduler-evidence

## Phase

Phase 1: Production Readiness

## Objective

Make the deployment environment audit a single operational handoff for both production deployment readiness and the hourly refresh scheduler state.

## Completed Work

- Added optional GitHub Actions scheduler evidence to `DeploymentEnvAudit`.
- Added `--include-scheduler` support to `deploy env`.
- Passed the same scheduler evidence into `phase verify --include-scheduler --include-env`.
- Added Markdown and CSV deployment environment audit output for the latest `Refresh Market Cache` run.
- Included scheduler failure blockers and action items in deployment environment audit summaries.
- Updated deployment documentation to use `deploy env --include-scheduler --include-failure-log`.
- Added regression coverage for scheduler failure evidence inside deployment environment audit output.

## Changed Files

- `docs/deployment.md`
- `src/cli/index.ts`
- `src/lib/ingestion/deploymentEnvAudit.ts`
- `src/lib/ingestion/phase1Verification.ts`
- `tests/unit/cli.test.ts`
- `tests/unit/deploymentEnvAudit.test.ts`
- `docs/checkpoints/phase-1-deploy-env-scheduler-evidence.md`

## Database Migrations

None.

## Commands Run

```bash
npm.cmd test -- tests/unit/deploymentEnvAudit.test.ts tests/unit/githubActionsScheduler.test.ts tests/unit/phaseVerification.test.ts tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd --silent run cli -- deploy env --repo MyiZzz/POT --include-scheduler --include-failure-log --format markdown
npm.cmd --silent run cli -- phase verify --include-scheduler --include-env --include-failure-log --repo MyiZzz/POT --format markdown
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- . ':!docs/checkpoints' | Select-String -Pattern 'postgres://[^\s<]|postgresql://[^\s<]|VERCEL_TOKEN=[A-Za-z0-9]|DATABASE_URL=[A-Za-z0-9]|CRON_SECRET=[A-Za-z0-9]|BLOB_READ_WRITE_TOKEN=[A-Za-z0-9]|sk-[A-Za-z0-9_-]{20,}|gho_[A-Za-z0-9_]{20,}|BEGIN (RSA|OPENSSH|EC|DSA) PRIVATE KEY' -CaseSensitive:$false
git ls-files .env.local .env .vercel node_modules .next
```

## Verification Result

- Focused deployment/scheduler/phase/CLI suite passed: 4 files, 116 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- `deploy env --include-scheduler --include-failure-log` now reports:
  - `GitHub Actions Deploy to Vercel workflow`
  - `GitHub Actions Refresh Market Cache scheduler`
  - deploy failure category `missing_vercel_deploy_configuration`
  - scheduler failure category `vercel_deployment_disabled`
  - scheduler evidence including HTTP 402 and `DEPLOYMENT_DISABLED`
- `phase verify --include-scheduler --include-env --include-failure-log` now includes scheduler failure evidence inside the deployment environment audit check.
- Lint passed with `eslint . --max-warnings=0`.
- Full test suite passed: 33 files, 402 tests.
- Production build passed and generated all current app and API routes.
- `git diff --check` passed.
- Secret pattern scan over the code diff returned no matches.
- `.env.local`, `.env`, `.vercel`, `node_modules`, and `.next` are not tracked by git.

## Known Risks

- Production deployment remains blocked until `VERCEL_TOKEN` is set as a GitHub repository secret.
- The hourly scheduler remains blocked by Vercel project/account availability: the latest `Refresh Market Cache` run returned HTTP 402 `DEPLOYMENT_DISABLED`.
- Production runtime ingestion remains unverified without a working production origin and required Vercel runtime environment variables such as `DATABASE_URL` and refresh secret.
- The new scheduler evidence is read-only; it does not trigger refresh, deployment, Vercel account changes, or game actions.

## Next Checkpoint

After the Vercel project/account live state and `VERCEL_TOKEN` are restored, rerun `deploy env --include-scheduler --include-failure-log`, rerun the `Deploy to Vercel` and `Refresh Market Cache` workflows, and verify that production deployment and hourly refresh advance past preflight.

## Commit Hash

Code checkpoint commit: `b471506ce1e437073fb0483d82b6ea3743973c0a`

## Git Tag

`phase-1-deploy-env-scheduler-evidence`
