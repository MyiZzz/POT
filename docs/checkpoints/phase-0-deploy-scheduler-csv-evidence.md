# Checkpoint: Phase 0 Deploy Scheduler CSV Evidence

- checkpoint name: phase-0-deploy-scheduler-csv-evidence
- phase: Phase 0 - Repo, Git, checkpoint, and baseline verification
- created at: 2026-06-22T12:02:07+08:00
- implementation commit: same checkpoint commit
- git tag: phase-0-deploy-scheduler-csv-evidence

## Objective

Make the read-only GitHub Actions scheduler audit easier to capture as spreadsheet-safe deployment evidence after each push.

## Completed Work

- Added CSV output for `npm run cli -- deploy scheduler`.
- Included scheduler summary, latest success age, recent workflow runs, action items, notes, and errors in the CSV export.
- Added a read-only manual boundary to CSV rows so the output is clear that it does not trigger refresh, deployment, or game actions.
- Wired `--format csv` through CLI output selection and usage help.
- Documented scheduler CSV handoff usage in deployment guidance.
- Added unit coverage for scheduler CSV output and CLI help text.

## Changed Files

- `src/lib/ingestion/githubActionsScheduler.ts`
- `src/cli/index.ts`
- `tests/unit/githubActionsScheduler.test.ts`
- `tests/unit/cli.test.ts`
- `docs/deployment.md`
- `docs/checkpoints/phase-0-deploy-scheduler-csv-evidence.md`

## Database Migrations

- None.
- No Postgres writes were performed.
- Docker/Compose was not started.

## Commands Run

```powershell
npm.cmd test -- --run tests/unit/githubActionsScheduler.test.ts tests/unit/cli.test.ts
npm.cmd --silent run cli -- deploy scheduler --format csv
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --include-unit-tests --format json
```

## Verification Result

- Focused scheduler/CLI tests passed: 2 files, 61 tests.
- `deploy scheduler --format csv` exited 0 and reported scheduler status `missing` because the latest `Refresh Market Cache` workflow run failed.
- Typecheck passed.
- Lint passed with zero warnings.
- Full unit suite passed: 33 files, 390 tests.
- Production build passed.
- Local Phase 1 verifier exited 0 and reported `pass=25`, `warning=1`, `blocked=1`.
- The remaining verifier warning is local Docker/Compose availability.
- The remaining verifier block is local warehouse sync because `POT_LOCAL_DATABASE_URL` is not configured.

## CSV Surface Result

`npm run cli -- deploy scheduler --format csv` emits rows grouped by:

- `summary`
- `run`
- `action_item`
- `note`
- `error`

Each row includes:

- row type and section,
- workflow/run names and values,
- scheduler status and run conclusions,
- run IDs, events, branches, and URLs,
- action items and notes,
- a read-only scheduler audit boundary.

## Deployment Status

- Commit push should still trigger the GitHub Actions `Deploy to Vercel` workflow.
- The deployment workflow is expected to fail before deployment until repository secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` are configured.
- The scheduler audit reported latest workflow run `27921186387` as a failed scheduled run at `2026-06-21T23:39:45Z`.
- Vercel project `pot` remains `live=false` until deployment credentials or local CLI connectivity are restored.

## Known Risks

- This checkpoint is an operational evidence export improvement only; it does not configure scheduler secrets or Vercel deployment secrets.
- CSV rows intentionally flatten action items and notes into semicolon-delimited cells.
- Successful production deployment still requires the missing Vercel repository secrets or a working authenticated Vercel CLI path.

## Next Checkpoint

- Restore the Vercel deployment secrets so pushed commits can produce current production deployments, or continue strengthening deployment and Phase 1 evidence while credentials are unavailable.
