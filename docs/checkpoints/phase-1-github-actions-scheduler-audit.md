# Checkpoint: phase-1-github-actions-scheduler-audit

## Phase

Phase 1: production ingestion readiness and cache freshness.

## Objective

Add a read-only deployment scheduler audit so stale production cache reports can distinguish endpoint health from a stale or failing GitHub Actions hourly refresh fallback.

## Completed Work

- Added a GitHub Actions scheduler audit module for parsing `gh run list` JSON output.
- Added freshness evaluation for the latest successful `refresh-market-cache.yml` workflow run.
- Added Markdown and JSON report support through `npm run cli -- deploy scheduler`.
- Added recovery actions for stale, missing, unavailable, or failed scheduler evidence.
- Documented the scheduler audit in deployment operations.

## Changed Files

- `docs/checkpoints/phase-1-github-actions-scheduler-audit.md`
- `docs/deployment.md`
- `src/cli/index.ts`
- `src/lib/ingestion/githubActionsScheduler.ts`
- `tests/unit/cli.test.ts`
- `tests/unit/githubActionsScheduler.test.ts`

## Database Migrations

None.

This checkpoint only adds read-only scheduler diagnostics.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/githubActionsScheduler.test.ts tests/unit/cli.test.ts
npm.cmd --silent run cli -- deploy scheduler --repo MyiZzz/POT --workflow refresh-market-cache.yml --format markdown
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
```

## Verification Result

- Targeted scheduler and CLI tests passed: 2 files, 10 tests.
- Live scheduler audit ran successfully and reported the current GitHub Actions fallback as stale.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 20 files, 206 tests.
- Production build passed and generated the expected app/API route graph.

## Data Verification

- Scheduler audit should parse recent GitHub Actions runs without exposing secrets.
- Scheduler audit should mark recent successful runs as fresh.
- Scheduler audit should mark older successful runs as stale and show recovery actions.
- Scheduler audit should show failed latest runs separately from older successful runs.
- CLI usage should list `deploy scheduler`.

## Strategy Test Result

Not a strategy-ranking change. Existing strategy tests must pass as part of the full suite.

## UI / Browser Verification

No browser UI changed. Build verification is still required before deployment.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- The CLI audit depends on GitHub CLI authentication for live scheduler evidence.
- The audit diagnoses scheduler recency but does not configure GitHub Actions secrets, Vercel secrets, or `DATABASE_URL`.
- Phase 1 remains blocked until production cache freshness, `DATABASE_URL`, and remote/local sync are actually configured and verified.

## Next Checkpoint

Use the scheduler audit beside production smoke to decide whether stale cache is caused by scheduler recency, refresh endpoint failure, or missing production credentials.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-github-actions-scheduler-audit-prod`
