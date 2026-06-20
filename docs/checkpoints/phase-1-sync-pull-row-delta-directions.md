# Checkpoint: phase-1-sync-pull-row-delta-directions

## Phase

Phase 1: Postgres data foundation and full market ingestion verification.

## Objective

Make `sync pull` comparison output more audit-ready by showing whether each row-count difference means the pulled warehouse has more rows, the local cache has more rows, or both sides match. This supports the goal.md requirement that local CLI sync/audit/status flows make cloud-to-local recovery decisions explicit.

## Completed Work

- Added `rowDeltaDirections` to `SyncPullComparison`.
- Classified every sync-pull row set as:
  - `matched`,
  - `pulled_has_more`,
  - `local_has_more`.
- Added the direction column to the Sync Pull Markdown report.
- Preserved the existing write-safety behavior:
  - `pulled_ahead` still recommends `sync pull --write --merge`,
  - `local_ahead` still recommends skipping replacement,
  - same-hour row count differences still recommend merge,
  - same-hour snapshot hash mismatches still require investigation.
- Added unit coverage for mixed positive and negative row deltas.

## Changed Files

- `docs/checkpoints/phase-1-sync-pull-row-delta-directions.md`
- `src/lib/db/syncPull.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/syncPull.test.ts`

## Database Migrations

None.

This checkpoint only changes local comparison metadata and report rendering. It does not write Postgres rows, alter schemas, or apply migrations.

## Commands Run

```bash
npm.cmd test -- tests/unit/syncPull.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

## Verification Result

- Focused sync pull tests passed: 1 file, 17 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 31 files, 345 tests.
- Production build passed.

## Current Vercel Evidence

Read-only Vercel project checks before this checkpoint still showed an external project/live-state blocker, not an application build failure:

- project id: `prj_HxYDmM5WcjD71LGHYyh0EPhXuEzs`
- project name: `pot`
- project live: `false`
- latest deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
- latest deployment state: `READY`
- latest deployment target: `production`
- latest deployment Git SHA: `07a563becc295c98bfe24169713a226ae361996d`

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

This checkpoint improves CLI/report observability for sync pull decisions. It does not resolve the current Vercel project live-state blocker. After pushing this checkpoint, the connected Vercel project should be inspected again to confirm whether a new deployment was created.

## Known Risks

- `rowDeltaDirections` is based on aggregate row counts, not per-row identity diffs.
- Operators should still use merge for row-count differences unless a bounded audit proves replacement is intentional.
- Production remains unable to prove runtime freshness while the Vercel deployment is disabled.

## Next Checkpoint

Push `main` and `phase-1-sync-pull-row-delta-directions`, then rerun Vercel project/deployment inspection. If Vercel remains `live: false`, continue Phase 1 project improvements locally while treating deployment as an external account/project state blocker.

## Commit Hash

Implementation commit: `e8a1ee6d68ab01d3f50f830424faabce5b7d2ed6`

## Git Tag

`phase-1-sync-pull-row-delta-directions`
