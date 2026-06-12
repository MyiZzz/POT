# Checkpoint: phase-1-verifier-scheduler-evidence

## Phase

Phase 1: production ingestion readiness and cache freshness.

## Objective

Make Phase 1 verification optionally include GitHub Actions scheduler recency evidence so production smoke, cache freshness, and hourly fallback status can be audited in one report.

## Completed Work

- Added optional scheduler audit evidence to `Phase1VerificationReport`.
- Added a `GitHub Actions scheduler` check to the Phase 1 verifier.
- Mapped fresh scheduler evidence to pass, stale or unavailable evidence to warning, and missing successful run evidence to blocked.
- Added `--include-scheduler` to `npm run cli -- phase verify`.
- Updated deployment documentation to include scheduler evidence in production Phase 1 verification.

## Changed Files

- `docs/checkpoints/phase-1-verifier-scheduler-evidence.md`
- `docs/deployment.md`
- `src/cli/index.ts`
- `src/lib/ingestion/phase1Verification.ts`
- `tests/unit/cli.test.ts`
- `tests/unit/phaseVerification.test.ts`

## Database Migrations

None.

This checkpoint only changes read-only verification reporting.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/phaseVerification.test.ts tests/unit/githubActionsScheduler.test.ts tests/unit/cli.test.ts
npm.cmd --silent run cli -- phase verify --include-unit-tests --include-scheduler --production-url https://pot-puce-seven.vercel.app --proxy http://127.0.0.1:7890 --format markdown
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
```

## Verification Result

- Targeted Phase verifier, scheduler, and CLI tests passed: 3 files, 27 tests.
- Live Phase verifier with `--include-scheduler` ran successfully and recorded the current GitHub Actions fallback as stale.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 20 files, 207 tests.
- Production build passed and generated the expected app/API route graph.

## Data Verification

- Phase verifier should omit scheduler checks unless `--include-scheduler` is used.
- Phase verifier should record scheduler repo, workflow, status, latest run, latest successful run, and last success age.
- Stale scheduler evidence should include `workflow_dispatch` and `deploy smoke --refresh-cache` recovery actions.
- CLI usage should document `--include-scheduler`.
- No secret values or database URLs should be printed.

## Strategy Test Result

Not a strategy-ranking change. Existing strategy tests must pass as part of the full suite.

## UI / Browser Verification

No browser UI changed. Build verification is still required before deployment.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- Live scheduler evidence depends on GitHub CLI authentication.
- The verifier diagnoses scheduler recency but does not configure GitHub Actions secrets, Vercel secrets, or `DATABASE_URL`.
- Phase 1 remains blocked until production cache freshness, `DATABASE_URL`, and remote/local sync are actually configured and verified.

## Next Checkpoint

Use `phase verify --include-scheduler` after deployment so scheduler stale state is captured beside production smoke and warehouse blockers.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-verifier-scheduler-evidence-prod`
