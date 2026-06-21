# Checkpoint: phase-1-production-url-guidance

## Phase

Phase 1: Postgres data foundation and full market ingestion verification.

## Objective

Keep Phase 1 verifier guidance aligned with the production URL fallback behavior added in the previous checkpoint. The report already used `REFRESH_URL` as a production URL source, but one note still only mentioned `--production-url` and `POT_PRODUCTION_URL`.

## Completed Work

- Updated Phase 1 verifier production deployment guidance to mention `REFRESH_URL`.
- Tightened the Phase verifier regression test so both production evidence and deployment environment guidance mention the same three URL sources.

## Changed Files

- `docs/checkpoints/phase-1-production-url-guidance.md`
- `src/lib/ingestion/phase1Verification.ts`
- `tests/unit/phaseVerification.test.ts`

## Database Migrations

None.

This checkpoint only changes verifier guidance text and test assertions. It does not write Postgres rows, alter schemas, or apply migrations.

## Commands Run

```bash
npm.cmd test -- tests/unit/phaseVerification.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --format markdown --retry-count 0 --concurrency 2 --timeout-ms 10000
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown --retry-count 0 --concurrency 2 --timeout-ms 10000
git diff --check
added-line secret pattern scan
```

## Verification Result

- Focused Phase verifier tests passed: 1 file, 30 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 32 files, 359 tests.
- Production build passed.
- Phase 1 verifier without bounded unit tests completed: 24 passed, 2 warnings, 3 blocked, and now prints `--production-url, POT_PRODUCTION_URL, or REFRESH_URL` for production deployment evidence.
- Phase 1 verifier with bounded unit evidence completed: 25 passed, 1 warning, 3 blocked.
- Bounded Phase 1 unit evidence passed: 12 files, 239 tests.
- Ingestion dry run remained read-only: 1135 assets, 1135 market snapshots, 3672 exchange pairs, 29 raw samples.
- Raw sample source coverage: `poe2scout:27`, `poe_ninja:1`, `poe2db:1`.
- Latest dry-run snapshot hour: `2026-06-21T19:00:00.000Z`.
- Latest dry-run snapshot hash: `9039b5c8e0a20100085db291db25ed0a0dc92e55e58a8c6fdcbf546db47debbc`.
- Local cache freshness passed with age 1 minute.
- `git diff --check` passed.
- Added-line secret hygiene scan found no sensitive patterns.

## Remaining Blockers

- Remote sync audit is blocked because `DATABASE_URL` is not configured in this environment.
- Local sync audit is blocked because `POT_LOCAL_DATABASE_URL` is not configured in this environment.
- Protected hourly cron readiness is blocked by missing `CRON_SECRET` or `POE2ARB_REFRESH_SECRET`, and missing `DATABASE_URL`.
- Local runtime readiness is warning because Docker CLI/Compose is not available on PATH.
- Vercel production availability remains externally blocked until the connected project/account is restored to live state.

## Operational Boundaries

- Did not read or print `.env.local`.
- Did not start Docker or Docker Compose.
- Did not write Postgres rows.
- Did not apply database migrations.
- Did not trigger direct `vercel --prod`.
- Did not send refresh secrets or call protected refresh endpoints.

## Strategy Test Result

No strategy generation, route math, playbook logic, scanner ranking, or backtest simulation changed.

## UI / Browser Verification

`npm.cmd run build` passed for the Next.js app and generated all app routes. No UI layout or browser interaction changed.

## Production Deployment Verification

This checkpoint only updates local verifier guidance. After pushing this checkpoint, inspect the connected Vercel project again to confirm whether the Git push created a new deployment.

## Known Risks

- This improves operator guidance, but it does not restore Vercel live state or configure production database credentials.
- `REFRESH_URL` must remain a non-secret base production URL for the guidance to be safe and accurate.

## Next Checkpoint

Push `main` and `phase-1-production-url-guidance`, then rerun Vercel project/deployment inspection. If Vercel remains `live: false`, continue Phase 1 improvements locally while treating deployment as an external account/project state blocker.

## Commit Hash

Implementation commit: `fba443103ad962b6a99a00cd369c6aa51c019091`

## Git Tag

`phase-1-production-url-guidance`
