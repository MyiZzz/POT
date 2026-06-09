# Checkpoint: phase-1-local-postgres-target

## Phase

Phase 1: Postgres data foundation.

## Objective

Separate cloud/remote Postgres from the local research replica so local experiments can be run through `POT_LOCAL_DATABASE_URL` without risking accidental writes to the cloud authority.

## Completed Work

- Added explicit database targets: `remote` and `local`.
- Kept `remote` as the default target for production, Vercel cron, and existing CLI commands.
- Mapped `remote` to `DATABASE_URL`.
- Mapped `local` to `POT_LOCAL_DATABASE_URL`.
- Added `--local` / `--db-target local` support for `db status`, `db migrate`, data refresh persistence, data audit, sync status, strategy persistence, and quant persistence.
- Added `sync pull --from local` for reading from a local Postgres research replica.
- Added target/env-var details to database status output.
- Updated local/warehouse audit notes so they name the selected env var instead of always saying `DATABASE_URL`.
- Documented cloud vs local Postgres workflows in README and `.env.example`.
- Added unit coverage for target parsing, URL selection, masking, and credential redaction.

## Changed Files

- `.env.example`
- `README.md`
- `src/cli/index.ts`
- `src/lib/db/audit.ts`
- `src/lib/db/client.ts`
- `src/lib/db/migrations.ts`
- `src/lib/db/postgresPull.ts`
- `src/lib/db/postgresStore.ts`
- `src/lib/db/researchStore.ts`
- `tests/unit/db.test.ts`

## Database Migrations

None.

## Commands Run

```bash
npm.cmd test -- tests/unit/db.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run cli -- db status --format json
npm.cmd run cli -- db status --local --format json
npm.cmd run cli -- data audit --remote --format json
npm.cmd run cli -- data audit --local --format json
npm.cmd run cli -- sync pull --from local --format json
npm.cmd run cli -- sources validate --format json
npm.cmd run cli -- data refresh --dry-run --format json
git diff --check
```

Also ran a changed-diff sensitive-word scan that filters placeholder `postgresql://...` and masked `****` URLs. No actual credential values were found.

## Verification Result

- `npm.cmd test -- tests/unit/db.test.ts`: passed, 19 tests.
- `npm.cmd run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm.cmd run lint`: passed.
- `npm.cmd test`: passed, 8 files and 52 tests.
- `npm.cmd run build`: passed and generated all current app/API routes.
- `db status --format json`: passed and reported target `remote`, env var `DATABASE_URL`, configured false.
- `db status --local --format json`: passed and reported target `local`, env var `POT_LOCAL_DATABASE_URL`, configured false.
- `data audit --remote --format json`: passed and reported `DATABASE_URL is not configured`.
- `data audit --local --format json`: passed and reported `POT_LOCAL_DATABASE_URL is not configured`.
- `sync pull --from local --format json`: passed as a controlled no-op with `ok=false` and `POT_LOCAL_DATABASE_URL is not configured`.
- `sources validate --format json`: passed. POE2Scout and poe2db returned ok; poe.ninja remained degraded with HTTP 400 validation errors; reference-only sources remained degraded/disabled as expected.
- `data refresh --dry-run --format json`: passed and returned no-write ingestion counts from live sources.
- `git diff --check`: passed.

Note: one parallel `typecheck` and `build` run produced a transient `.next/types/routes.js` race. Rerunning `npm.cmd run typecheck` sequentially passed, and `npm.cmd run build` passed.

## Strategy Test Result

Not strategy-specific. Existing strategy and benchmark tests passed as part of the full suite.

## UI / Browser Verification

No UI change. `npm.cmd run build` passed and production deployment should verify API health after Vercel deploy.

## Known Risks

- Cloud Postgres remains unverified because `DATABASE_URL` is not configured.
- Local Postgres remains unverified because `POT_LOCAL_DATABASE_URL` is not configured.
- The target selection is now explicit in CLI and storage functions, but live writes to either target still require real Postgres credentials and migration verification.

## Next Checkpoint

Configure and verify either Cloud Postgres/Neon or a local Postgres replica, then run `db migrate`, `data refresh --persist-postgres`, repeated ingestion, `data audit`, and `sync pull` against the selected target.

## Commit Hash

Implementation commit: `f6d498c77a5d2cf7a116e1bff21428afc273af28`

## Git Tag

`phase-1-local-postgres-target`
