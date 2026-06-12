# Checkpoint: phase-1-cache-stale-recovery-actions

## Phase

Phase 1: production ingestion readiness and cache freshness.

## Objective

Make stale or missing cache action items point to concrete recovery steps for production refresh instead of only saying to verify cron or GitHub Actions.

## Completed Work

- Added production-specific cache recovery action items to `buildCacheFreshness()`.
- Included the GitHub Actions `Refresh Market Cache` `workflow_dispatch` path as an explicit recovery option.
- Included `deploy smoke --refresh-cache` as an explicit recovery option when a refresh secret is configured.
- Updated ingestion status tests for stale and missing cache action items.
- Updated deployment documentation for `production cache stale` recovery.

## Changed Files

- `docs/checkpoints/phase-1-cache-stale-recovery-actions.md`
- `docs/deployment.md`
- `src/lib/ingestion/status.ts`
- `tests/unit/ingestionStatus.test.ts`

## Database Migrations

None.

This checkpoint only changes read-only readiness reporting and documentation.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/ingestionStatus.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
```

## Verification Result

- Targeted ingestion status tests passed: 1 file, 5 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 19 files, 198 tests.
- Production build passed and generated the expected app/API route graph.

## Data Verification

- Stale cache action items should mention `workflow_dispatch`.
- Stale cache action items should mention `deploy smoke --refresh-cache`.
- Missing cache action items should mention the production workflow dispatch recovery path.
- No secret values or database URLs should be printed.

## Strategy Test Result

Not a strategy-ranking change. Existing strategy tests must pass as part of the full suite.

## UI / Browser Verification

No browser UI changed. `npm.cmd --silent run build` verifies the app and API route graph compiles.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- The action items are only useful if GitHub Actions secrets or a local refresh secret are configured correctly.
- Phase 1 remains blocked until production cache freshness, `DATABASE_URL`, and remote/local sync are actually configured and verified.

## Next Checkpoint

Deploy the improved cache recovery guidance, then run production smoke and Phase verifier to confirm stale cache reports include the concrete recovery steps.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-cache-stale-recovery-actions-prod`
