# Checkpoint: phase-1-snapshot-hash-audit

## Phase

Phase 1: Postgres data foundation.

## Objective

Add deterministic latest-snapshot hash evidence to local cache, database overview, and local/remote sync audit outputs so the CLI can compare row counts, latest hours, and exact snapshot content.

## Completed Work

- Added a shared snapshot hash utility for latest-hour market snapshot rows and exchange pair rows.
- Added `latestSnapshotHash` to local cache audits.
- Added `latestSnapshotHash` to database overview reads when a warehouse connection is available.
- Added `localLatestSnapshotHash`, `remoteLatestSnapshotHash`, and `latestSnapshotHashMatches` to remote comparison results.
- Added a `snapshot_mismatch` comparison status for same-hour, same-row-count data with different latest snapshot content.
- Exposed snapshot hash evidence in `db status`, `data audit`, `sync status`, ingestion dry-run, and sync-pull markdown outputs.
- Added unit coverage for stable hashing, hash changes on content changes, and snapshot mismatch classification.

## Changed Files

- `src/cli/index.ts`
- `src/lib/db/audit.ts`
- `src/lib/db/index.ts`
- `src/lib/db/migrations.ts`
- `src/lib/db/snapshotHash.ts`
- `tests/unit/dashboard.test.ts`
- `tests/unit/db.test.ts`

## Database Migrations

None. The hash is computed from existing warehouse rows and does not require schema changes.

## Commands Run

```bash
npm.cmd test -- tests/unit/db.test.ts
npm.cmd test -- tests/unit/dashboard.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run cli -- sources validate --format json
npm.cmd run cli -- data refresh --dry-run --format json
npm.cmd run cli -- db migrate --dry-run --local --format json
npm.cmd run cli -- data audit --remote --format json
npm.cmd run cli -- data audit --local --format json
npm.cmd run cli -- sync status --format json
git diff --check
```

Also ran a changed-diff credential-shape scan. No credential-shaped values were found.

## Verification Result

- `npm.cmd test -- tests/unit/db.test.ts`: passed, 21 tests.
- `npm.cmd test -- tests/unit/dashboard.test.ts`: passed, 3 tests.
- `npm.cmd run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm.cmd run lint`: passed.
- `npm.cmd test`: passed, 8 files and 57 tests.
- `npm.cmd run build`: passed and generated all current app/API routes.
- `sources validate --format json`: passed. POE2Scout returned ok with 12 sample items; poe2db returned ok; poe.ninja remained degraded with HTTP 400 validation errors; reference-only sources remained degraded/disabled as expected.
- `data refresh --dry-run --format json`: passed with `dryRun=true`, `localCacheWritten=false`, `postgresWritten=false`, 1079 assets/snapshots, 1400 exchange pairs, 7305 item-history rows, 7305 daily market stats, 30 raw samples, and latest snapshot hash `cb7faf4ff17b8de817a250dc9a59896a79f80d65a0e9be60b5cf5d847ff60c4e`.
- `db migrate --dry-run --local --format json`: passed with target `local`, env var `POT_LOCAL_DATABASE_URL`, `configured=false`, and `connectionRequired=false`.
- `data audit --remote --format json`: passed against cached local state with 1079 market snapshots, 1400 exchange pairs, latest snapshot hour `2026-06-09T04:00:00.000Z`, latest snapshot hash `2a0cf0e7531ae7db89158b2c9c99c89e67aa6033dd7506fca5abd52b6afe587c`, and `DATABASE_URL` reported as not configured.
- `data audit --local --format json`: passed with the same cached latest snapshot hash and `POT_LOCAL_DATABASE_URL` reported as not configured.
- `sync status --format json`: passed and exposed the same local latest snapshot hash in the sync comparison.
- `git diff --check`: passed.

## Strategy Test Result

Existing strategy coverage passed in the full suite. No strategy ranking or route-generation code changed.

## UI / Browser Verification

No UI rendering code changed. `npm.cmd run build` passed. Production deployment should verify `/dashboard`, `/market`, `/api/market`, and `/api/ingestion` after push.

## Known Risks

- Cloud Postgres hash comparison remains unverified because `DATABASE_URL` is not configured locally.
- Local Postgres hash comparison remains unverified because `POT_LOCAL_DATABASE_URL` is not configured locally.
- Snapshot hashes are exact latest-hour content evidence. A separate live refresh within the same hour can produce a different hash if captured timestamps or prices differ, even when row counts and snapshot hour match.
- The production cron endpoint remains protected and requires the configured secret for a real cron refresh.

## Next Checkpoint

Configure a real Postgres target, run `db migrate`, persist a full market refresh, then verify `data audit` reports matching local/remote row counts, latest snapshot hour, and latest snapshot hash.

## Commit Hash

Implementation commit: `f28e8fd57e8bf4d2fd9c6c9748bec1839b6c2e5e`

## Git Tag

`phase-1-snapshot-hash-audit`
