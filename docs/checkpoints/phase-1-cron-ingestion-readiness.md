# Checkpoint: phase-1-cron-ingestion-readiness

## Phase

Phase 1: Postgres Data Foundation

## Objective

Expose a safe, production-facing readiness signal for hourly Vercel Cron ingestion so missing database and refresh-secret prerequisites are visible from the ingestion API and Sources UI without leaking credentials.

## Completed Work

- Added public cron readiness metadata to `/api/ingestion` through `getIngestionStatus`.
- Reported whether `/api/cron/refresh` is secret-protected, whether the authoritative database is configured and connected, whether migrations are pending, and which non-secret requirements are still missing.
- Kept secret values redacted; only environment variable names are exposed.
- Added Sources page UI rows for cron route, protection, production readiness, and missing requirements.
- Replaced the prior generic warehouse note with cron-specific readiness notes.
- Added unit coverage for missing cron/database requirements, non-leakage of secret values, migration readiness, and the updated dashboard ingestion slice shape.

## Changed Files

- `src/lib/ingestion/status.ts`
- `src/app/sources/page.tsx`
- `tests/unit/db.test.ts`
- `tests/unit/dashboard.test.ts`

## Database Migrations

No new migration. This checkpoint improves observability for the existing `0001_postgres_foundation` and `0002_strategy_run_membership` migration requirements.

## Commands Run

```bash
npm.cmd test -- tests/unit/db.test.ts tests/unit/dashboard.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- data audit --remote --local --format json
npm.cmd --silent run cli -- db status --format json
npm.cmd --silent run cli -- sources validate --format json
npm.cmd --silent run cli -- data refresh --dry-run --format json
git diff --check
git diff -U0 | Select-String -Pattern 'PASSWORD|PRIVATE KEY|BEGIN RSA|BEGIN OPENSSH|test-refresh-value' -CaseSensitive
```

## Verification Result

- Targeted tests passed: 2 files, 29 tests.
- Full test suite passed: 8 files, 82 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `eslint . --max-warnings=0`.
- Production build passed and generated all current app and API routes, including `/sources`, `/api/ingestion`, and `/api/cron/refresh`.
- `db status --format json` reported `DATABASE_URL` not configured, 0 applied migrations, and 2 pending migrations.
- `git diff --check` passed with only CRLF normalization warnings.
- Changed-diff credential scan found no password/private-key material. It only matched the inert `test-refresh-value` assertion used to prove the value is not emitted.

## Data Verification

- `data audit --remote --local --format json` reported local cache counts: 1080 assets, 1080 market snapshots, 1400 exchange pairs, 7522 item history rows, 7522 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T19:00:00.000Z`, and latest snapshot hash `8c0feb8a8015a8d822ca2eb919e8acd42b92b5cbf84357c5ce6ca64ff6601e62`.
- Remote warehouse comparison remains `not_configured` because `DATABASE_URL` is not configured.
- Local warehouse comparison remains `not_configured` because `POT_LOCAL_DATABASE_URL` is not configured.
- `sources validate --format json` reported POE2Scout `ok` with 12 sample items, poe2db `ok` with 1 sample item, poe.ninja `degraded` on current public endpoint 400 responses, reference-only sources degraded, and GGG CX API disabled without credentials.
- `data refresh --dry-run --format json` reported `dryRun: true`, `localCacheWritten: false`, `postgresWritten: false`, 1080 assets, 1080 market snapshots, 1400 exchange pairs, 7522 item history rows, 7522 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T19:00:00.000Z`, and latest snapshot hash `a3941cb58c3711d98fc338b29ded89acf4778c23461b677d4399b905df733acf`.

## UI / Browser Verification

No local browser server was started for this checkpoint. `next build` verified the Sources page and ingestion API compile. Production Vercel verification should confirm `/sources` renders the new cron readiness rows and `/api/ingestion` includes the new `cron` object after push.

## Known Risks

- Cron production readiness will remain `false` until `CRON_SECRET` or `POE2ARB_REFRESH_SECRET` is configured and `DATABASE_URL` points to a reachable migrated database.
- The readiness object is intentionally diagnostic; it does not configure Vercel Cron or create database credentials.
- Cloud/local Postgres migration and sync verification remain blocked until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.
- poe.ninja remains degraded with current public endpoint behavior; POE2Scout remains the primary live source.

## Next Checkpoint

Configure cloud Postgres/Neon and local Postgres connection strings, run `db migrate`, then verify hourly cron persistence with `/api/cron/refresh?persist=required` using the configured refresh secret.

## Commit Hash

`8e3c44edf5a138386b4744dc70a408100ea2bbbc`

## Git Tag

`phase-1-cron-ingestion-readiness`
