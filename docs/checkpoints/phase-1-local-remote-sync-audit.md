# Checkpoint: phase-1-local-remote-sync-audit

## Phase

Phase 1: Postgres data foundation and full market ingestion.

## Objective

Add a read-only local/remote warehouse audit posture so POT can report whether local cache data is synced with the configured Cloud Postgres warehouse, while safely degrading when `DATABASE_URL` is absent.

## Completed Work

- Added `RemoteDataComparison` and `compareLocalToDatabase()` for local-vs-warehouse row and latest-hour comparison.
- Updated `data audit --remote` JSON and Markdown output with `remoteComparison`.
- Added `sync status` as a read-only CLI command for local/remote warehouse status checks.
- Added `sync` to `/api/ingestion` so the Web UI and API expose the same comparison posture.
- Updated `/sources` Warehouse panel with sync status, local/remote latest hours, and row deltas.
- Updated README CLI documentation for `data audit --remote` and `sync status`.
- Added unit coverage for remote audit states including missing configuration, incomplete schema, remote-behind-local, and in-sync.

## Changed Files

- `README.md`
- `src/app/sources/page.tsx`
- `src/cli/index.ts`
- `src/lib/db/audit.ts`
- `src/lib/ingestion/status.ts`
- `tests/unit/db.test.ts`

## Database Migrations

None.

## Commands Run

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run cli -- data audit --remote --format json
npm run cli -- sync status --format json
npm run cli -- sources validate --format json
git diff --check
```

Also ran a changed-file sensitive-word scan. No actual credential values were found.

## Verification Result

- `npm run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm run lint`: passed.
- `npm test`: passed, 7 files and 33 tests.
- `npm run build`: passed and generated `/sources`, `/api/ingestion`, and existing app/API routes.
- `data audit --remote --format json`: passed and reported `remoteComparison.status = not_configured` because `DATABASE_URL` is absent.
- `sync status --format json`: passed and reported the same read-only local/remote comparison result.
- `sources validate --format json`: passed; POE2Scout and poe2db returned ok, poe.ninja remained degraded with HTTP 400 validation errors, reference-only sources remained degraded/disabled as expected.
- `git diff --check`: passed.

## Strategy Test Result

Existing strategy, market, quant, backtest, and database tests passed as part of the full suite. This checkpoint does not change strategy ranking.

## UI / Browser Verification

`npm run build` passed for `/sources` with the new sync rows. Production smoke verification should be run after deployment.

## Known Risks

- Cloud Postgres remains unverified because `DATABASE_URL` is not configured.
- `sync status` is intentionally read-only; it does not implement remote-to-local pull or local cache overwrite.
- Remote row comparison uses available warehouse overview counts, not per-window snapshot hash comparison yet.
- Live poe.ninja validation is still degraded; the app continues with POE2Scout primary data and local cache fallback.

## Next Checkpoint

Add remote pull/backfill planning once Cloud Postgres credentials are available, or extend audit to compare per-hour snapshot hashes after warehouse history is populated.

## Commit Hash

Implementation commit: `24b3f272dbaa7114119f0f8f003979f033bb911c`

## Git Tag

`phase-1-local-remote-sync-audit`
