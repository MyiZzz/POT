# Checkpoint: Phase 0 Deploy Workflow Failure Diagnosis

- checkpoint name: phase-0-deploy-workflow-failure-diagnosis
- phase: Phase 0 - Deployment Evidence
- created at: 2026-06-23T04:30:12+08:00
- implementation commit: same checkpoint commit
- git tag: phase-0-deploy-workflow-failure-diagnosis

## Objective

Make the latest GitHub Actions `Deploy to Vercel` workflow run part of deployment environment and Phase 1 verification evidence, including a classified failed-log diagnosis when deployment fails before reaching Vercel.

## Baseline Evidence

- Latest pushed commit before this checkpoint was `8afa816360eb19a3c86727b5ae50288483a0e7f4`.
- Latest `Deploy to Vercel` workflow run was `27981112448`.
- That workflow failed before deployment because `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` were unset in GitHub repository secrets.
- `deploy env` and `phase verify --include-env` reported missing GitHub secret names, but did not expose the latest deploy workflow run id, head sha, failed-log category, or failure evidence.

## Completed Work

- Added deployment workflow run parsing for GitHub Actions `Deploy to Vercel` runs.
- Added failed-log diagnosis for missing Vercel deployment secrets.
- Added latest deploy workflow evidence to `deploy env` Markdown and CSV output.
- Added latest deploy workflow evidence to the Phase 1 `deployment_env_audit` check.
- Reused `--include-failure-log` so the CLI can classify failed deploy workflow logs without exposing secret values.
- Updated CLI usage and deployment documentation.
- Added unit tests for deployment env audit and Phase verifier output.

## Changed Files

- `src/lib/ingestion/deploymentEnvAudit.ts`
- `src/lib/ingestion/phase1Verification.ts`
- `src/cli/index.ts`
- `tests/unit/deploymentEnvAudit.test.ts`
- `tests/unit/phaseVerification.test.ts`
- `tests/unit/cli.test.ts`
- `docs/deployment.md`
- `docs/checkpoints/phase-0-deploy-workflow-failure-diagnosis.md`

## Database Migrations

- None.
- No Postgres writes were performed.
- Docker/Compose was not started.
- No production refresh request was triggered by this checkpoint.

## Commands Run

```powershell
gh run list -R MyiZzz/POT --branch main --limit 10 --json databaseId,workflowName,status,conclusion,event,headSha,headBranch,createdAt,updatedAt,url
npm.cmd test -- --run tests/unit/deploymentEnvAudit.test.ts tests/unit/phaseVerification.test.ts tests/unit/cli.test.ts -t "Deploy to Vercel workflow|documents source health CSV output"
npm.cmd run typecheck
npm.cmd --silent run cli -- phase verify --include-env --include-failure-log --format csv
npm.cmd --silent run cli -- deploy env --url https://pot-puce-seven.vercel.app --repo MyiZzz/POT --include-failure-log --format csv
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --include-env --include-failure-log --format csv
```

## Verification Result

- Focused tests passed: 3 files, 3 tests, 101 skipped.
- Typecheck passed.
- Lint passed with zero warnings.
- Full unit suite passed: 33 files, 395 tests.
- Production build passed.
- Full Phase 1 verifier with unit evidence, deployment environment evidence, and deploy workflow failed-log diagnosis exited 0 and reported:
  - `pass=26`
  - `warning=1`
  - `blocked=4`
- The `deployment_env_audit` verifier check now includes:
  - latest deploy workflow run id `27981112448`
  - latest deploy workflow status `completed/failure`
  - latest deploy workflow head sha `8afa816360eb19a3c86727b5ae50288483a0e7f4`
  - failure category `missing_vercel_deploy_secrets`
  - failed-log evidence naming `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID`
- `deploy env --include-failure-log --format csv` emits `github,github,deploy_workflow` rows for the latest run id, head sha, failure category, and failure evidence.
- The remaining warning is local Docker/Compose availability.
- The remaining blocked items are expected external/runtime gaps: remote warehouse not configured, local warehouse not configured, deployment env audit missing production/current Vercel deployment evidence and deploy secrets, and protected hourly cron missing Vercel runtime secrets/database URL.

## Deployment Result

- This checkpoint improves deployment failure diagnosis only.
- It does not configure GitHub repository secrets.
- It does not restore Vercel project/account availability.
- The latest Vercel production deployment is still expected to remain on the old deployment until the missing GitHub secrets and Vercel project/account live state are fixed.

## Known Risks

- `deploy env --include-failure-log` and `phase verify --include-env --include-failure-log` depend on local `gh` authentication and permission to read workflow logs.
- Deployment diagnosis is evidence classification, not recovery. The missing secrets must be configured outside the repository.
- Phase 1 production completion still requires Vercel availability plus production `DATABASE_URL`, migration, and sync evidence.

## Next Checkpoint

- Restore Vercel project/account live state and GitHub deploy secrets, then rerun deploy workflow, deployment env audit, scheduler audit, production smoke, and full Phase 1 verification against the active deployment.
