# Checkpoint: phase-1-remote-sync-pull

## Phase

Phase 1: Postgres data foundation and full market ingestion.

## Objective

Add the remote-to-local sync pull path so a local `MarketState` can be rebuilt from the Cloud Postgres warehouse after `DATABASE_URL` is configured.

## Completed Work

- Added `pullMarketStateWithClient()` and `pullMarketStateFromPostgres()` for read-only warehouse reconstruction.
- Rebuilds market snapshots, exchange edges, latest source health, raw samples, and recipe rules from Postgres rows.
- Supports latest-hour pull by default and optional `--since` / `--until` snapshot windows.
- Added `sync pull --from remote` CLI command.
- Kept `sync pull` safe by default: it previews the pulled audit result and only writes local cache when `--write` is provided.
- Added no-credential fallback output with `ok=false`, `wrote=false`, and `DATABASE_URL is not configured.`
- Updated README and architecture docs with the pull/rebuild path.
- Added unit coverage using a fixture-backed fake warehouse client.

## Changed Files

- `README.md`
- `docs/architecture.md`
- `src/cli/index.ts`
- `src/lib/db/index.ts`
- `src/lib/db/postgresPull.ts`
- `tests/unit/db.test.ts`

## Database Migrations

None.

## Commands Run

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run cli -- sync pull --from remote --format json
npm run cli -- data audit --remote --format json
npm run cli -- sources validate --format json
git diff --check
```

Also ran a changed-file sensitive-word scan. No actual credential values were found.

## Verification Result

- `npm run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm run lint`: passed.
- `npm test`: passed, 7 files and 34 tests.
- `npm run build`: passed and generated all current app/API routes.
- `sync pull --from remote --format json`: passed as safe no-credential fallback with `ok=false`, `wrote=false`, and `DATABASE_URL is not configured.`
- `data audit --remote --format json`: passed and reported `remoteComparison.status = not_configured` because `DATABASE_URL` is absent.
- `sources validate --format json`: passed; POE2Scout and poe2db returned ok, poe.ninja remained degraded with HTTP 400 validation errors, reference-only sources remained degraded/disabled as expected.
- `git diff --check`: passed.

## Strategy Test Result

Existing strategy, market, quant, backtest, and database tests passed as part of the full suite. The new pull test confirms recipe rules can be rebuilt from pulled snapshots.

## UI / Browser Verification

`npm run build` passed. This checkpoint changes CLI and DB library behavior only; production smoke verification should confirm the deployed app remains healthy.

## Known Risks

- Cloud Postgres remains unverified because `DATABASE_URL` is not configured.
- `sync pull --from remote --write` has not been tested against a live warehouse yet.
- Pull reconstructs recipes from snapshot naming rules because recipe rules are not stored as first-class warehouse rows.
- Pull reads raw samples by time window and limit, not by source-specific ingestion run yet.

## Next Checkpoint

Once Cloud Postgres credentials are configured, run migrations, persist a fresh state, then verify `sync pull --from remote --write` against the real warehouse.

## Commit Hash

Implementation commit: `efe4c35b8261a500a45f48e37e3956b0bf00e013`

## Git Tag

`phase-1-remote-sync-pull`
