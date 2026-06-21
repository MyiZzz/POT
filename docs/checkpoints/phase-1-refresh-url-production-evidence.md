# Checkpoint: phase-1-refresh-url-production-evidence

## Phase

Phase 1: Postgres data foundation and full market ingestion verification.

## Objective

Make Phase 1 production verification use the same non-secret production URL source as the scheduler. `deploy smoke` and `deploy env` already accepted `REFRESH_URL`, but `phase verify` only used `--production-url` or `POT_PRODUCTION_URL`, so a scheduler-configured environment could skip production smoke evidence in the Phase 1 report.

## Completed Work

- Added a small production URL selection helper with this priority: explicit CLI URL, `POT_PRODUCTION_URL`, then `REFRESH_URL`.
- Updated `phase verify`, `deploy env`, and `deploy smoke` to share the same production URL selection logic.
- Updated CLI usage and deployment docs to document `REFRESH_URL` fallback.
- Added unit coverage for production URL source priority and included it in the bounded Phase 1 unit suite.
- Updated Phase verifier notes so deployment environment guidance mentions `REFRESH_URL`.

## Changed Files

- `README.md`
- `docs/checkpoints/phase-1-refresh-url-production-evidence.md`
- `docs/deployment.md`
- `src/cli/index.ts`
- `src/lib/ingestion/phase1UnitSuite.ts`
- `src/lib/ingestion/phase1Verification.ts`
- `src/lib/ingestion/productionUrl.ts`
- `tests/unit/cli.test.ts`
- `tests/unit/phaseVerification.test.ts`
- `tests/unit/productionUrl.test.ts`

## Database Migrations

None.

This checkpoint only changes CLI production verification URL selection, docs, and tests. It does not write Postgres rows, alter schemas, or apply migrations.

## Commands Run

```bash
npm.cmd test -- tests/unit/productionUrl.test.ts tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd test -- tests/unit/productionUrl.test.ts tests/unit/phase1UnitSuite.test.ts tests/unit/cli.test.ts
npm.cmd run lint
npm.cmd test -- tests/unit/phaseVerification.test.ts tests/unit/productionUrl.test.ts tests/unit/phase1UnitSuite.test.ts tests/unit/cli.test.ts
npm.cmd test
npm.cmd run build
$env:REFRESH_URL='https://pot-puce-seven.vercel.app'; npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown --retry-count 0 --concurrency 2 --timeout-ms 10000
git diff --check
changed-content secret pattern scan
```

## Verification Result

- Focused production URL and CLI tests passed: 2 files, 46 tests.
- Focused Phase verifier / URL / bounded suite / CLI tests passed: 4 files, 78 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 32 files, 359 tests.
- Production build passed.
- Phase 1 verifier with `REFRESH_URL` fallback and bounded unit evidence completed: 25 passed, 1 warning, 4 blocked.
- Bounded Phase 1 unit evidence passed: 12 files, 239 tests.
- Phase verifier notes confirmed production evidence was read from `https://pot-puce-seven.vercel.app` without passing `--production-url`.
- Ingestion dry run remained read-only: 1135 assets, 1135 market snapshots, 3670 exchange pairs, 29 raw samples.
- Raw sample source coverage: `poe2scout:27`, `poe_ninja:1`, `poe2db:1`.
- Latest dry-run snapshot hour: `2026-06-21T19:00:00.000Z`.
- Latest dry-run snapshot hash: `5b644acc48b554d828f7e1fd83453f72c3b2b5e04811125832d7ec1d157b0723`.
- Local cache freshness passed with age 1 minute.
- `git diff --check` passed.
- Changed-content secret hygiene scan found no sensitive patterns.

## Remaining Blockers

- Production deployment smoke is blocked. The local Node-based smoke run used `REFRESH_URL` successfully, but all production endpoint probes failed with `fetch failed` or aborted requests in this environment.
- Remote sync audit is blocked because `DATABASE_URL` is not configured in this environment.
- Local sync audit is blocked because `POT_LOCAL_DATABASE_URL` is not configured in this environment.
- Protected hourly cron readiness is blocked by missing `CRON_SECRET` or `POE2ARB_REFRESH_SECRET`, and missing `DATABASE_URL`.
- Local runtime readiness is warning because Docker CLI/Compose is not available on PATH.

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

This checkpoint improves how local and CI verification discover the production URL. It does not resolve the current Vercel live-state or production availability blocker. After pushing this checkpoint, inspect the connected Vercel project again to confirm whether the Git push created a new deployment.

## Known Risks

- `REFRESH_URL` must remain a base production URL, not a protected endpoint URL with query parameters.
- Local Node fetch may fail even when Vercel control-plane evidence can still be read through the Vercel connector, so Vercel MCP/project checks remain useful for distinguishing network flakiness from account/project disabled state.
- Production remains unable to prove runtime freshness while the Vercel deployment is disabled or required production env vars are missing.

## Next Checkpoint

Push `main` and `phase-1-refresh-url-production-evidence`, then rerun Vercel project/deployment inspection. If Vercel remains `live: false`, continue Phase 1 improvements locally while treating deployment as an external account/project state blocker.

## Commit Hash

Implementation commit: `aea193a8370661d2cd4ea31931b6b57aaf48fcc4`

## Git Tag

`phase-1-refresh-url-production-evidence`
