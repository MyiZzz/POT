# Checkpoint: phase-2-strategy-warehouse-persistence

## Phase

Phase 2: Short-term arbitrage engine upgrade.

## Objective

Persist strategy scan results into the existing Postgres research warehouse tables when `DATABASE_URL` is configured.

## Completed Work

- Added `researchStore` Postgres persistence helpers for dry-run strategy scans.
- Upserts `strategy_runs` with baseline and experimental candidate counts plus the full scan payload.
- Upserts per-run `strategies` records while preserving the original scan strategy id in JSON payload.
- Rebuilds `strategy_edges` from each strategy step with best-available source asset ids and step payloads.
- Upserts `strategy_playbooks` with manual execution steps and abort conditions.
- Added `--persist-postgres` support to `scan --dry-run`.
- Preserved safe no-credential behavior: when `DATABASE_URL` is missing, the CLI reports `persistResult.skipped=true` and does not attempt a database write.
- Updated README and architecture documentation.
- Added unit coverage for strategy run, strategy, edge, and playbook warehouse writes through a fake `Queryable` client.

## Changed Files

- `README.md`
- `docs/architecture.md`
- `src/cli/index.ts`
- `src/lib/db/researchStore.ts`
- `tests/unit/db.test.ts`

## Database Migrations

None. This checkpoint uses the existing `strategy_runs`, `strategies`, `strategy_edges`, and `strategy_playbooks` tables from the Phase 1 warehouse migration.

## Commands Run

```bash
npm.cmd test -- tests/unit/db.test.ts
npm.cmd run typecheck
npm.cmd run cli -- scan --dry-run --top 8 --persist-postgres --format json
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run cli -- benchmark strategies --top 80 --format json
npm.cmd run cli -- data audit --remote --format json
npm.cmd run cli -- sources validate --format json
git diff --check
```

Also ran a changed-file sensitive-word scan. No actual credential values were found.

## Verification Result

- `npm.cmd test -- tests/unit/db.test.ts`: passed, 17 tests.
- `npm.cmd run typecheck`: passed with `next typegen && tsc --noEmit`.
- `scan --dry-run --top 8 --persist-postgres --format json`: passed and returned `persistResult.skipped=true` because `DATABASE_URL` is absent.
- `npm.cmd run lint`: passed.
- `npm.cmd test`: passed, 8 files and 46 tests.
- `npm.cmd run build`: passed and generated all current app/API routes.
- `benchmark strategies --top 80 --format json`: passed, 80 candidates, 75 promoted candidates, quadrilateral and multi-hop remained rejected as experimental.
- `data audit --remote --format json`: passed and reported `remoteComparison.status = not_configured`.
- `sources validate --format json`: passed; POE2Scout and poe2db returned ok, poe.ninja remained degraded with HTTP 400 validation errors, reference-only sources remained degraded/disabled as expected.
- `git diff --check`: passed.

## Strategy Test Result

The new database test verifies that a dry-run strategy scan writes `strategy_runs`, `strategies`, `strategy_edges`, and `strategy_playbooks`, including edge deletion before rewrite and conflict-safe edge upserts.

## UI / Browser Verification

`npm.cmd run build` passed. This checkpoint changes CLI and DB library behavior only; production smoke verification should confirm the deployed app remains healthy after Vercel deployment.

## Known Risks

- Cloud Postgres remains unverified because `DATABASE_URL` is not configured.
- `scan --persist-postgres` writes were tested through a fake `Queryable` client, not a live warehouse.
- Persisted `strategy_id` values are prefixed with the strategy scan run id so strategy history is preserved across scans; the original dry-run strategy id remains in the JSON payload.
- `strategy_edges` uses best-available source asset ids from strategy source refs. When a route leg cannot be mapped, the route part remains in the edge row and the full step payload remains available in JSON.

## Next Checkpoint

Configure Cloud Postgres credentials, run migrations, and verify `scan --dry-run --persist-postgres` against the live warehouse before enabling production strategy persistence from scheduled refresh paths.

## Commit Hash

Implementation commit: `8c71f75f735a3408b5d7340c549530fbcfb4048c`

## Git Tag

`phase-2-strategy-warehouse-persistence`
