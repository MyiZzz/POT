# Checkpoint: Phase 0 Deploy Env CSV Evidence

- checkpoint name: phase-0-deploy-env-csv-evidence
- phase: Phase 0 - Repo, Git, checkpoint, and baseline verification
- created at: 2026-06-22T10:52:03+08:00
- implementation commit: same checkpoint commit
- git tag: phase-0-deploy-env-csv-evidence

## Objective

Make Vercel deployment readiness failures easier to audit after each push by extending deployment environment evidence to cover deployment workflow secrets and CSV output.

## Completed Work

- Added `deploymentEnvAuditCsv` for deployment summary, Vercel project state, cron state, control-plane deployment evidence, production runtime evidence, GitHub Actions required secrets, blockers, action items, and notes.
- Wired `npm run cli -- deploy env ... --format csv` through the CLI.
- Updated CLI usage and format guidance to list deployment environment audits as CSV-capable.
- Added `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` to the required GitHub secret names checked by deployment environment audit.
- Updated Phase verifier deployment audit fixtures so complete deployment evidence includes both refresh scheduler secrets and Vercel deployment secrets.
- Added CSV redaction coverage for database URLs and credential-shaped key/value fragments.

## Changed Files

- `src/lib/ingestion/deploymentEnvAudit.ts`
- `src/cli/index.ts`
- `tests/unit/deploymentEnvAudit.test.ts`
- `tests/unit/phaseVerification.test.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-0-deploy-env-csv-evidence.md`

## Database Migrations

- None.
- No Postgres writes were performed.
- Docker/Compose was not started.

## Commands Run

```powershell
npm.cmd test -- --run tests/unit/deploymentEnvAudit.test.ts tests/unit/cli.test.ts
npm.cmd test -- --run tests/unit/deploymentEnvAudit.test.ts tests/unit/phaseVerification.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- deploy env --url https://pot-puce-seven.vercel.app --expected-git-sha 6761457 --timeout-ms 8000 --retry-count 0 --format csv
npm.cmd --silent run cli -- phase verify --local-only --include-unit-tests --format json
```

## Verification Result

- Focused deployment/CLI tests passed: 2 files, 65 tests.
- Focused deployment/phase verifier tests passed: 2 files, 47 tests.
- Typecheck passed.
- Lint passed with zero warnings.
- Full unit suite passed: 33 files, 386 tests.
- Production build passed.
- `deploy env --format csv` exited 0 and reported missing `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID`.
- Phase verifier local mode with unit evidence exited 0 and reported `pass=25`, `warning=1`, `blocked=1`.

## Deployment Evidence Result

`npm run cli -- deploy env --url https://pot-puce-seven.vercel.app --expected-git-sha 6761457 --timeout-ms 8000 --retry-count 0 --format csv` now emits rows grouped by:

- `summary`
- `vercel`
- `production`
- `github`
- `error`
- `blocker`
- `action_item`
- `note`

The live run reported these deployment blockers:

- production deployment git sha evidence unavailable,
- production ingestion status unavailable,
- missing GitHub repository secret `VERCEL_TOKEN`,
- missing GitHub repository secret `VERCEL_ORG_ID`,
- missing GitHub repository secret `VERCEL_PROJECT_ID`.

## Vercel Status

- GitHub push still triggers the `Deploy to Vercel` workflow.
- The workflow currently succeeds by skipping deployment when `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` are absent.
- Vercel project `pot` was still observed as `live=false` before this checkpoint.
- This checkpoint improves diagnosis; it does not restore the missing deployment secrets.

## Known Risks

- CSV rows intentionally flatten nested deployment evidence into semicolon-delimited cells.
- The live `deploy env` run used a short timeout and reported production ingestion unavailable; this is evidence of current reachability, not a code build failure.
- Production deployment still requires the missing Vercel repository secrets or a working authenticated Vercel CLI path.

## Next Checkpoint

- Restore the Vercel deployment secrets so pushed commits can create current production deployments, or continue strengthening local Phase 1 evidence until credentials are available.
