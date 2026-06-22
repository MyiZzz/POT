# Checkpoint: Phase 0 Scheduler Failure Log Diagnostics

- checkpoint name: phase-0-scheduler-failure-log-diagnostics
- phase: Phase 0 - Deployment Evidence
- created at: 2026-06-23T03:44:09+08:00
- implementation commit: same checkpoint commit
- git tag: phase-0-scheduler-failure-log-diagnostics

## Objective

Make `deploy scheduler` classify the latest failed GitHub Actions scheduler run from `gh run view --log-failed`, so deployment checkpoints can distinguish missing scheduler secrets, Vercel project/account availability failures, and other refresh HTTP failures without triggering a production refresh.

## Baseline Evidence

- Latest `Refresh Market Cache` workflow run `27972513422` failed on `main`.
- `gh run view 27972513422 -R MyiZzz/POT --log-failed` showed `CRON_SECRET` and `REFRESH_URL` were present and masked.
- The failed refresh returned HTTP 402 with body text `Payment required` and `DEPLOYMENT_DISABLED`.
- Vercel project state still reported `live=false` during the surrounding deployment audit.
- GitHub deploy workflow remained blocked by missing repository secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID`.

## Completed Work

- Added a scheduler failure diagnosis model with categories for Vercel deployment disabled, missing refresh secrets, refresh HTTP failures, and unknown logs.
- Added `--include-failure-log` to `deploy scheduler`.
- Kept the default scheduler audit lightweight; failed log inspection only runs when explicitly requested.
- Added Markdown and CSV output rows for the latest failure diagnosis, evidence, and recovery action.
- Filtered GitHub Actions command-echo lines from diagnosis evidence so script source lines do not get mistaken for runtime failures.
- Updated deployment docs and CLI usage help.

## Changed Files

- `src/lib/ingestion/githubActionsScheduler.ts`
- `src/cli/index.ts`
- `tests/unit/githubActionsScheduler.test.ts`
- `tests/unit/cli.test.ts`
- `docs/deployment.md`
- `docs/checkpoints/phase-0-scheduler-failure-log-diagnostics.md`

## Database Migrations

- None.
- No Postgres writes were performed.
- Docker/Compose was not started.
- No production refresh request was triggered by this checkpoint.

## Commands Run

```powershell
npm.cmd test -- --run tests/unit/githubActionsScheduler.test.ts tests/unit/cli.test.ts
npm.cmd test -- --run tests/unit/githubActionsScheduler.test.ts
npm.cmd --silent run cli -- unknown
npm.cmd test -- --run tests/unit/cli.test.ts -t "documents source health CSV output in CLI usage"
gh run view 27972513422 -R MyiZzz/POT --log-failed
npm.cmd --silent run cli -- deploy scheduler --include-failure-log --format csv
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --include-unit-tests --format json
```

## Verification Result

- Combined focused test command timed out because the full `cli.test.ts` file launches many CLI subprocesses.
- Focused scheduler tests passed: 1 file, 9 tests.
- Focused CLI usage test passed: 1 file, 1 test, 53 skipped.
- Live read-only scheduler CSV exited 0 and emitted `diagnosis,latest_failure,category,vercel_deployment_disabled`.
- Live scheduler diagnosis evidence included HTTP 402, `Payment required`, and `DEPLOYMENT_DISABLED`.
- Typecheck passed.
- Lint passed with zero warnings.
- Full unit suite passed: 33 files, 392 tests.
- Production build passed.
- Local Phase 1 verifier exited 0 and reported `pass=25`, `warning=1`, `blocked=1`.
- The remaining verifier warning is local Docker/Compose availability.
- The remaining verifier block is local warehouse sync because `POT_LOCAL_DATABASE_URL` is not configured.

## Scheduler Result

The live command:

```powershell
npm.cmd --silent run cli -- deploy scheduler --include-failure-log --format csv
```

reported:

- status: `missing`
- latest run: `27972513422`
- latest failure category: `vercel_deployment_disabled`
- recovery action: restore the Vercel project/account live state before rerunning the scheduler

## Deployment Status

- This checkpoint improves deployment diagnosis only.
- It does not restore Vercel project/account availability.
- It does not configure GitHub deploy repository secrets.
- Pushes to `main` are still expected to trigger the deploy workflow, but the deploy workflow cannot create a Vercel deployment until `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` are configured.
- The hourly scheduler cannot refresh production while the Vercel project/account returns HTTP 402 `DEPLOYMENT_DISABLED`.

## Known Risks

- `deploy scheduler --include-failure-log` depends on local `gh` authentication and permission to read workflow logs.
- The diagnosis is evidence classification, not recovery; Vercel account/project state still has to be fixed outside this code change.
- Phase 1 production completion still requires Vercel availability plus production `DATABASE_URL`, migration, and sync evidence.

## Next Checkpoint

- Restore Vercel project/account live state and deploy secrets, then rerun deploy workflow, scheduler audit, production smoke, and Phase 1 verification against the active deployment.
