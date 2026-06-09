# Checkpoint: phase-1-dual-target-audit

## Phase

Phase 1: Postgres data foundation.

## Objective

Make the documented `data audit --remote --local` and `sync status --remote --local` workflows real by returning independent remote and local warehouse comparison blocks in a single CLI run.

## Completed Work

- Added `DataAuditTargetResult` and `databaseTargets` support to data audit results.
- Added `compareLocalToDatabaseTargets` for independent per-target comparison maps.
- Added `auditMarketStateTargets` to collect remote and local database status concurrently.
- Updated CLI target parsing so `--remote --local` audits both warehouses instead of collapsing to one target.
- Updated JSON and markdown audit output to show separate remote and local comparison sections.
- Updated `sync status --remote --local` to use the same dual-target comparison path.
- Updated deployment documentation to recommend `data audit --remote --local` and include latest snapshot hash in Phase 1 cloud verification.
- Added unit coverage for independent local and remote comparison maps.

## Changed Files

- `docs/deployment.md`
- `src/cli/index.ts`
- `src/lib/db/audit.ts`
- `tests/unit/db.test.ts`

## Database Migrations

None. This checkpoint changes audit orchestration and output only.

## Commands Run

```bash
npm.cmd test -- tests/unit/db.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run cli -- data audit --remote --local --format json
npm.cmd run cli -- sync status --remote --local --format json
npm.cmd run cli -- data audit --remote --local --format markdown
npm.cmd run cli -- sources validate --format json
npm.cmd run cli -- data refresh --dry-run --format json
npm.cmd run cli -- db migrate --dry-run --local --format json
git diff --check
```

Also ran a changed-diff credential-shape scan. No credential-shaped values were found.

## Verification Result

- `npm.cmd test -- tests/unit/db.test.ts`: passed, 22 tests.
- `npm.cmd run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm.cmd run lint`: passed.
- `npm.cmd test`: passed, 8 files and 58 tests.
- `npm.cmd run build`: passed and generated all current app/API routes.
- `data audit --remote --local --format json`: passed. The result contained `databaseTargets.remote` and `databaseTargets.local`; both reported `not_configured` in the current local environment, with `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` identified separately.
- `sync status --remote --local --format json`: passed with both `remote` and `local` target blocks.
- `data audit --remote --local --format markdown`: passed and printed separate `Cache / Remote Warehouse Comparison` and `Cache / Local Warehouse Comparison` sections.
- Cached local audit remained at 1079 market snapshots, 1400 exchange pairs, latest snapshot hour `2026-06-09T04:00:00.000Z`, and latest snapshot hash `2a0cf0e7531ae7db89158b2c9c99c89e67aa6033dd7506fca5abd52b6afe587c`.
- `sources validate --format json`: passed. POE2Scout returned ok with 12 sample items; poe2db returned ok; poe.ninja remained degraded with HTTP 400 validation errors; reference-only sources remained degraded/disabled as expected.
- `data refresh --dry-run --format json`: passed with `dryRun=true`, `localCacheWritten=false`, `postgresWritten=false`, 1079 assets/snapshots, 1400 exchange pairs, 7305 item-history rows, 7305 daily market stats, 30 raw samples, and latest snapshot hash `4e843bddd1bb04fbc64be026ca29d8ff2196f30eea54a50d26cc6430ab301bd8`.
- `db migrate --dry-run --local --format json`: passed with target `local`, env var `POT_LOCAL_DATABASE_URL`, and `connectionRequired=false`.
- `git diff --check`: passed.

## Strategy Test Result

Existing strategy coverage passed in the full suite. No strategy-ranking or route-generation code changed.

## UI / Browser Verification

No UI rendering code changed. `npm.cmd run build` passed. Production deployment should verify API/page health after push.

## Known Risks

- Remote and local database comparisons still report `not_configured` until real `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` values are provided.
- This checkpoint proves the dual-target audit workflow and output shape, not a successful live Postgres write.
- Production cron remains protected by secret and should be run with real database credentials before marking Phase 1 cloud ingestion complete.

## Next Checkpoint

Configure real Postgres credentials, run `db migrate`, persist a full market refresh, then verify `data audit --remote --local` reports matching row counts, latest snapshot hour, and latest snapshot hash.

## Commit Hash

Implementation commit: `2396830a16867b5a1ae71ca7852bf9438f3b5f74`

## Git Tag

`phase-1-dual-target-audit`
