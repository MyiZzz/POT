# Checkpoint: phase-1-poe2scout-array-shape-guard

## Phase

Phase 1: Postgres data foundation and full market ingestion verification.

## Objective

Make the primary POE2Scout ingestion adapter resilient to response-shape drift where collection fields stop being arrays or contain malformed non-object rows. This directly supports the goal.md Phase 1 requirement for POE2Scout response-shape change tests using fixture samples.

## Completed Work

- Added runtime array-shape guards for POE2Scout collection fields.
- Protected the league endpoint parser from non-array responses.
- Protected category discovery from non-array `CurrencyCategories` and `UniqueCategories`.
- Protected source validation from non-array probe-category `Items`.
- Protected refresh ingestion from non-array category `Items`, unique `Items`, and snapshot-pair responses.
- Skips malformed non-object rows inside otherwise valid arrays instead of throwing.
- Preserves usable rows when one POE2Scout collection shape drifts.
- Emits degraded notes for malformed collection fields so source health reflects the issue.

## Changed Files

- `docs/checkpoints/phase-1-poe2scout-array-shape-guard.md`
- `src/lib/sources/poe2scout.ts`
- `tests/unit/sources.test.ts`

## Database Migrations

None.

This checkpoint only changes source adapter parsing and fixture-based tests. It does not write Postgres rows, alter schemas, or apply migrations.

## Commands Run

```bash
npm.cmd test -- tests/unit/sources.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff --unified=0 -- . ':!package-lock.json' | Select-String -Pattern '^\+.*(postgres://|postgresql://|sk-[A-Za-z0-9]|ghp_[A-Za-z0-9]|vercel_[A-Za-z0-9]|BEGIN PRIVATE KEY|DATABASE_URL=|CRON_SECRET=|REFRESH_URL=)'
```

## Verification Result

- Focused POE2Scout source tests passed: 1 file, 21 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 31 files, 348 tests.
- Production build passed.
- `git diff --check` passed.
- Added-line secret hygiene scan found no secret values.

## Current Vercel Evidence

Read-only Vercel project checks before this checkpoint still showed an external project/live-state blocker, not an application build failure:

- project id: `prj_HxYDmM5WcjD71LGHYyh0EPhXuEzs`
- project name: `pot`
- project live: `false`
- latest deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
- latest deployment state: `READY`
- latest deployment target: `production`
- latest deployment Git SHA: `07a563becc295c98bfe24169713a226ae361996d`
- public `/api/ingestion` response: `402 DEPLOYMENT_DISABLED`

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

This checkpoint improves primary source ingestion resilience. It does not resolve the current Vercel project live-state blocker. After pushing this checkpoint, the connected Vercel project should be inspected again to confirm whether a new deployment was created.

## Known Risks

- The new guards classify aggregate array-shape failures; they do not validate every POE2Scout field semantically.
- Malformed collections can still reduce coverage for affected categories until POE2Scout restores the expected shape.
- Production remains unable to prove runtime freshness while the Vercel deployment is disabled.

## Next Checkpoint

Push `main` and `phase-1-poe2scout-array-shape-guard`, then rerun Vercel project/deployment inspection. If Vercel remains `live: false`, continue Phase 1 project improvements locally while treating deployment as an external account/project state blocker.

## Commit Hash

Implementation commit: `5b482f31dc0baa628531a0d3d6135af39360996e`

## Git Tag

`phase-1-poe2scout-array-shape-guard`
