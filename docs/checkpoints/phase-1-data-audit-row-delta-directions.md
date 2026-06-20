# Checkpoint: phase-1-data-audit-row-delta-directions

## Phase

Phase 1: Postgres data foundation and full market ingestion verification.

## Objective

Make `data audit` and Phase 1 sync verification show the direction of each local-vs-warehouse row-count difference. This supports the goal.md requirement that local CLI audit/sync/status workflows compare local and remote row counts, latest hours, and snapshot hashes with enough evidence to choose pull, push, or investigation actions.

## Completed Work

- Added row-count direction metadata to `RemoteDataComparison`.
- Classified every audited row set as:
  - `matched`,
  - `remote_has_more`,
  - `local_has_more`,
  - `unknown`.
- Added the directions to:
  - `data audit --format markdown`,
  - `data audit --format json`,
  - Phase 1 verification sync-audit evidence,
  - the Sources page sync/status table.
- Preserved existing audit statuses and repair actions:
  - `not_configured`,
  - `unreachable`,
  - `schema_incomplete`,
  - `empty_remote`,
  - `stale_remote`,
  - `behind_local`,
  - `remote_ahead`,
  - `snapshot_mismatch`,
  - `in_sync`.
- Kept fixture compatibility by treating absent direction metadata as `unknown` in renderers.

## Changed Files

- `docs/checkpoints/phase-1-data-audit-row-delta-directions.md`
- `src/app/sources/page.tsx`
- `src/cli/index.ts`
- `src/lib/db/audit.ts`
- `src/lib/ingestion/phase1Verification.ts`
- `tests/unit/cli.test.ts`
- `tests/unit/db.test.ts`
- `tests/unit/phaseVerification.test.ts`

## Database Migrations

None.

This checkpoint only changes comparison metadata and report rendering. It does not write Postgres rows, alter schemas, or apply migrations.

## Commands Run

```bash
npm.cmd test -- tests/unit/db.test.ts tests/unit/cli.test.ts tests/unit/phaseVerification.test.ts tests/unit/dashboard.test.ts tests/unit/ingestionStatus.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff --unified=0 -- . ':!package-lock.json' | Select-String -Pattern '^\+.*(postgres://|postgresql://|sk-[A-Za-z0-9]|ghp_[A-Za-z0-9]|vercel_[A-Za-z0-9]|BEGIN PRIVATE KEY|DATABASE_URL=|CRON_SECRET=|REFRESH_URL=)'
```

## Verification Result

- Focused audit/CLI/phase/status tests passed: 5 files, 135 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 31 files, 345 tests.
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

`npm.cmd run build` passed for the Next.js app and generated all app routes, including `/sources`. No browser interaction changed.

## Production Deployment Verification

This checkpoint improves local/remote audit observability. It does not resolve the current Vercel project live-state blocker. After pushing this checkpoint, the connected Vercel project should be inspected again to confirm whether a new deployment was created.

## Known Risks

- Row-count directions are aggregate table-level signals, not per-row identity diffs.
- Operators should still use `sync pull --format markdown` or targeted warehouse audit before replacing local cache files.
- Production remains unable to prove runtime freshness while the Vercel deployment is disabled.

## Next Checkpoint

Push `main` and `phase-1-data-audit-row-delta-directions`, then rerun Vercel project/deployment inspection. If Vercel remains `live: false`, continue Phase 1 project improvements locally while treating deployment as an external account/project state blocker.

## Commit Hash

Implementation commit: `ea80da4a9c0b5d0c56be9e576e2d552d34a18647`

## Git Tag

`phase-1-data-audit-row-delta-directions`
