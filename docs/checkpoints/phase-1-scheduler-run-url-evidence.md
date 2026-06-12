# Checkpoint: phase-1-scheduler-run-url-evidence

## Phase

Phase 1: production ingestion readiness and cache freshness.

## Objective

Make GitHub Actions scheduler evidence directly traceable from CLI and Phase verifier reports by including the latest workflow run URL.

## Completed Work

- Triggered the `Refresh Market Cache` workflow manually through `workflow_dispatch`.
- Verified the workflow completed successfully and refreshed the production cache.
- Added the latest run URL to the scheduler Markdown table.
- Added latest run URL and latest successful run URL to Phase verifier scheduler evidence.
- Exposed production smoke retry, retry-delay, and concurrency controls in the CLI for proxy or transient network failures.
- Updated unit tests for scheduler Markdown and Phase verifier evidence.

## Changed Files

- `docs/checkpoints/phase-1-scheduler-run-url-evidence.md`
- `src/lib/ingestion/githubActionsScheduler.ts`
- `src/lib/ingestion/phase1Verification.ts`
- `src/cli/index.ts`
- `docs/deployment.md`
- `tests/unit/cli.test.ts`
- `tests/unit/githubActionsScheduler.test.ts`
- `tests/unit/phaseVerification.test.ts`

## Database Migrations

None.

This checkpoint only changes read-only evidence reporting and records the operational refresh result.

## Commands Run

```bash
gh workflow run refresh-market-cache.yml -R MyiZzz/POT --ref main
gh run watch 27419937206 -R MyiZzz/POT --exit-status
npm.cmd --silent test -- tests/unit/githubActionsScheduler.test.ts tests/unit/phaseVerification.test.ts tests/unit/cli.test.ts
npm.cmd --silent run cli -- deploy smoke --url https://pot-puce-seven.vercel.app --proxy http://127.0.0.1:7890 --concurrency 1 --retry-count 5 --retry-delay-ms 1000 --format json
npm.cmd --silent run cli -- phase verify --include-unit-tests --include-scheduler --production-url https://pot-puce-seven.vercel.app --proxy http://127.0.0.1:7890 --concurrency 1 --retry-count 5 --retry-delay-ms 1000 --format markdown
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
```

## Verification Result

- GitHub Actions workflow run `27419937206` completed successfully.
- Targeted scheduler, Phase verifier, and CLI tests passed: 3 files, 27 tests.
- Production smoke passed with low-concurrency retry settings: endpoint failures 0, cache status fresh, cache age 16 minutes.
- Phase verifier with scheduler evidence reported: 16 passed, 1 warning, 3 blocked.
- Phase verifier recorded scheduler status fresh and linked run `https://github.com/MyiZzz/POT/actions/runs/27419937206`.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 20 files, 207 tests.
- Production build passed and generated the expected app/API route graph.

## Data Verification

- GitHub Actions workflow run `27419937206` completed successfully.
- Production smoke should report cache status `fresh`.
- Phase verifier with `--include-scheduler` should report local cache freshness as pass.
- Phase verifier with `--include-scheduler` should report GitHub Actions scheduler as pass.
- Scheduler evidence should include GitHub Actions run URLs.
- Smoke and Phase verifier CLI usage should expose retry/concurrency controls.

## Strategy Test Result

Not a strategy-ranking change. Existing strategy tests must pass as part of the full suite.

## UI / Browser Verification

No browser UI changed. Build verification is still required before deployment.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- Phase 1 remains blocked until `DATABASE_URL`, remote warehouse sync, and local warehouse sync are configured and verified.
- Cache freshness can become stale again if hourly scheduling stops or secrets drift.

## Next Checkpoint

Configure and verify the cloud Postgres `DATABASE_URL`, then rerun Phase verifier with production and scheduler evidence.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-scheduler-run-url-evidence-prod`
