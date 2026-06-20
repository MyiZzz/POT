# Checkpoint: phase-1-raw-sample-source-coverage

## Phase

Phase 1: Postgres data foundation and full market ingestion verification.

## Objective

Strengthen Phase 1 raw sample audit evidence by reporting raw sample coverage per source instead of only a total row count. This supports the goal.md requirement that source observability, degraded-source handling, and raw sample persistence be verifiable from CLI reports.

## Completed Work

- Added `rawSampleSourceCounts` to the local market audit result.
- Updated Phase 1 `raw_sample_audit` evidence to show raw sample distribution by source.
- Kept POE2Scout raw sample coverage as the hard primary-source requirement.
- Reports sources without raw samples as evidence without blocking fixture-based reports for optional or degraded secondary sources.
- Updated unit fixtures and tests for DB audit, ingestion status, ingestion API, and Phase verifier output.

## Changed Files

- `docs/checkpoints/phase-1-raw-sample-source-coverage.md`
- `src/lib/db/audit.ts`
- `src/lib/ingestion/phase1Verification.ts`
- `tests/unit/db.test.ts`
- `tests/unit/ingestionApi.test.ts`
- `tests/unit/ingestionStatus.test.ts`
- `tests/unit/phaseVerification.test.ts`

## Database Migrations

None.

This checkpoint only changes local audit evidence and tests. It does not write Postgres rows, alter schemas, or apply migrations.

## Commands Run

```bash
npm.cmd test -- tests/unit/db.test.ts tests/unit/phaseVerification.test.ts tests/unit/ingestionApi.test.ts tests/unit/ingestionStatus.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
git diff --check
git diff --unified=0 -- . ':!package-lock.json' | Select-String -Pattern '^\+.*(postgres://|postgresql://|sk-[A-Za-z0-9]|ghp_[A-Za-z0-9]|vercel_[A-Za-z0-9]|BEGIN PRIVATE KEY|DATABASE_URL=|CRON_SECRET=|REFRESH_URL=)'
```

## Verification Result

- Focused audit/verifier/API/status tests passed: 4 files, 84 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 31 files, 353 tests.
- Production build passed.
- Phase 1 verifier with bounded unit evidence completed: 25 passed, 1 warning, 3 blocked.
- Bounded Phase 1 unit evidence passed: 11 files, 233 tests.
- Ingestion dry run remained read-only: 1135 assets, 1135 market snapshots, 3558 exchange pairs, 29 raw samples.
- Raw sample source coverage: `poe2scout:27`, `poe_ninja:1`, `poe2db:1`.
- Primary source raw samples: yes.
- Sources without raw samples: none.
- Latest dry-run snapshot hour: `2026-06-20T21:00:00.000Z`.
- Latest dry-run snapshot hash: `6480773647dad4982499ff6a990ddef04124d88ffbf678f02ee03b021bb61508`.
- `git diff --check` passed.
- Added-line secret hygiene scan found no secret values.

## Current Vercel Evidence

The most recent read-only Vercel project checks before this checkpoint still showed an external project/live-state blocker, not an application build failure:

- project id: `prj_HxYDmM5WcjD71LGHYyh0EPhXuEzs`
- project name: `pot`
- project live: `false`
- latest deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
- latest deployment state: `READY`
- latest deployment target: `production`
- public `/api/ingestion` response: `402 DEPLOYMENT_DISABLED`
- deployments after `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`: none

## Operational Boundaries

- Did not read or print `.env.local`.
- Did not start Docker or Docker Compose.
- Did not write Postgres rows.
- Did not apply database migrations.
- Did not trigger direct `vercel --prod`.

## Strategy Test Result

No strategy generation, route math, playbook logic, scanner ranking, or backtest simulation changed.

## UI / Browser Verification

`npm.cmd run build` passed for the Next.js app and generated all app routes. No UI layout or browser interaction changed.

## Production Deployment Verification

This checkpoint improves local Phase 1 audit evidence. It does not resolve the current Vercel project live-state blocker. After pushing this checkpoint, the connected Vercel project should be inspected again to confirm whether a new deployment was created.

## Known Risks

- The raw sample source distribution is audit evidence, not a new persisted warehouse column.
- Optional or degraded source sample gaps are evidence-only unless POE2Scout coverage is missing.
- Production remains unable to prove runtime freshness while the Vercel deployment is disabled.

## Next Checkpoint

Push `main` and `phase-1-raw-sample-source-coverage`, then rerun Vercel project/deployment inspection. If Vercel remains `live: false`, continue Phase 1 improvements locally while treating deployment as an external account/project state blocker.

## Commit Hash

Implementation commit: `d32de1c65b59194b2d4da61b708f9caee5695452`

## Git Tag

`phase-1-raw-sample-source-coverage`
