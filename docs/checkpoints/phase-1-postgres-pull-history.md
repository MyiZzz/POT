# Checkpoint: phase-1-postgres-pull-history

## Phase

Phase 1: Postgres Data Foundation

## Objective

Make `sync pull`/Postgres warehouse reads more rebuildable by restoring market snapshot `history` from `item_history_hourly`, rather than relying only on history embedded in `market_snapshots_hourly.raw_json`.

## Completed Work

- Added `item_history_hourly` reads to `pullMarketStateWithClient`.
- Reconstructed `MarketSnapshot.history` by matching source, league, realm, and asset id.
- Preserved existing snapshot raw JSON history as a fallback, while filtering invalid, non-positive, and future history points.
- Extended the warehouse read unit test so snapshot raw JSON explicitly has `history` removed and the pulled state must rebuild history from `item_history_hourly`.
- Verified the rebuilt pulled state reproduces the fixture item history row count.

## Changed Files

- `src/lib/db/postgresPull.ts`
- `tests/unit/db.test.ts`

## Database Migrations

No new migration. This checkpoint uses the existing `item_history_hourly` table from `0001_postgres_foundation`.

## Commands Run

```bash
npm.cmd test -- tests/unit/db.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
git diff --check
npm.cmd --silent run cli -- sync pull --from remote --format json
npm.cmd --silent run cli -- data audit --remote --local --format json
npm.cmd run build
npm.cmd --silent run cli -- db migrate --dry-run --format json
npm.cmd --silent run cli -- db status --format json
npm.cmd --silent run cli -- sources validate --format json
npm.cmd --silent run cli -- data refresh --dry-run --format json
```

## Verification Result

- Target DB test passed: 1 file, 23 tests.
- Full test suite passed: 8 files, 62 tests.
- Typecheck passed.
- Lint passed with `--max-warnings=0`.
- Production build passed with all current Next.js app and API routes generated.
- `git diff --check` passed.
- Changed-diff credential scan found no credential-shaped values.

## Data Verification

- `sync pull --from remote --format json` returned `ok: false`, `wrote: false`, and `DATABASE_URL is not configured`; it did not write local cache.
- `data audit --remote --local --format json` reported local cache counts: 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7519 item history rows, 7519 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T08:00:00.000Z`.
- Remote and local warehouse comparisons remain `not_configured` because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.
- `data refresh --dry-run --format json` reported no writes and 7519 item history rows / 7519 daily market stats in the dry-run audit.

## Strategy Test Result

No strategy algorithm changed in this checkpoint. Existing full test suite and build still passed.

## UI / Browser Verification

No UI code changed. `npm.cmd run build` verified all app routes still compile and generate.

## Known Risks

- Live cloud pull cannot be exercised until `DATABASE_URL` is configured.
- Default pull still reads market snapshots in the requested/latest snapshot window; this checkpoint improves historical reconstruction for that pulled window, not full season backfill.
- `poe.ninja` remains degraded with current public endpoint behavior; POE2Scout remains the primary source.

## Next Checkpoint

Continue Phase 1 by enabling a configured cloud Postgres path when credentials are available, then run migrations, a real `sync pull --from remote`, and local/remote latest snapshot hash comparison. If credentials remain unavailable, continue with code-side verification for sync/backfill/postgres pull edge cases.

## Commit Hash

`d59041cbd9d6eeb77b39645b5c4bea9bc03ab6f0`

## Git Tag

`phase-1-postgres-pull-history`
