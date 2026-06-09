# Checkpoint: phase-1-vercel-hourly-cron-config

## Phase

Phase 1: Postgres Data Foundation

## Objective

Register the protected production refresh endpoint as a first-class Vercel Cron job so the project can run hourly ingestion from Vercel once the authoritative `DATABASE_URL` is configured.

## Completed Work

- Added root `vercel.json` with a `crons` entry for `/api/cron/refresh`.
- Scheduled the cron job with the hourly expression `0 * * * *`.
- Added `CRON_REFRESH_PATH` and `CRON_REFRESH_SCHEDULE` constants to ingestion status.
- Exposed the configured schedule through `/api/ingestion` cron readiness.
- Displayed the cron schedule on the Sources page warehouse status table.
- Added a unit test that reads `vercel.json` and verifies it stays aligned with the ingestion readiness constants.

## Changed Files

- `vercel.json`
- `src/lib/ingestion/status.ts`
- `src/app/sources/page.tsx`
- `tests/unit/dashboard.test.ts`
- `tests/unit/vercelConfig.test.ts`

## Database Migrations

No new migration. This checkpoint wires Vercel scheduling to the existing protected refresh route and existing Postgres persistence path.

## Commands Run

```bash
npm.cmd test -- tests/unit/vercelConfig.test.ts tests/unit/dashboard.test.ts tests/unit/db.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- data audit --remote --local --format json
npm.cmd --silent run cli -- sources validate --format json
npm.cmd --silent run cli -- data refresh --dry-run --format json
git diff --check
git diff -U0 | Select-String -Pattern 'PASSWORD|PRIVATE KEY|BEGIN RSA|BEGIN OPENSSH|CRON_SECRET|DATABASE_URL|TOKEN|SECRET' -CaseSensitive
```

## Verification Result

- Targeted tests passed: 3 files, 30 tests.
- Full test suite passed: 9 files, 83 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `eslint . --max-warnings=0`.
- Production build passed and generated all current app and API routes, including `/api/cron/refresh`, `/api/ingestion`, and `/sources`.
- `vercelConfig.test.ts` verified `vercel.json` uses the same cron path and schedule as ingestion readiness.
- `git diff --check` passed with only CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values.

## Data Verification

- `data audit --remote --local --format json` reported local cache counts: 1080 assets, 1080 market snapshots, 1400 exchange pairs, 7522 item history rows, 7522 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T19:00:00.000Z`, and latest snapshot hash `8c0feb8a8015a8d822ca2eb919e8acd42b92b5cbf84357c5ce6ca64ff6601e62`.
- Remote warehouse comparison remains `not_configured` because `DATABASE_URL` is not configured.
- Local warehouse comparison remains `not_configured` because `POT_LOCAL_DATABASE_URL` is not configured.
- `sources validate --format json` reported POE2Scout `ok` with 12 sample items, poe2db `ok` with 1 sample item, poe.ninja `degraded` on current public endpoint 400 responses, reference-only sources degraded, and GGG CX API disabled without credentials.
- `data refresh --dry-run --format json` reported `dryRun: true`, `localCacheWritten: false`, `postgresWritten: false`, 1080 assets, 1080 market snapshots, 1400 exchange pairs, 7522 item history rows, 7522 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T19:00:00.000Z`, and latest snapshot hash `45bd274469e6035986795a2acbe4cd0a1c9806b098a5fd4e710504a58fb30098`.

## UI / Browser Verification

No local browser server was started for this checkpoint. `next build` verified the Sources page compiles with the new cron schedule row. Production Vercel verification after push should confirm `/api/ingestion` includes `cron.schedule` and `/sources` renders `cron schedule`.

## Known Risks

- Vercel hourly cron activation must be confirmed by the production deployment. Vercel validates cron configuration at deployment time.
- `DATABASE_URL` is still required before scheduled refreshes can persist authoritative hourly snapshots.
- `POT_LOCAL_DATABASE_URL` is still required before local warehouse sync can be verified.
- The cron route is already secret-protected in production; unauthorized calls should continue to return 401.
- poe.ninja remains degraded with current public endpoint behavior; POE2Scout remains the primary live source.

## Next Checkpoint

Configure `DATABASE_URL`, run `db migrate`, then verify the scheduled cron path writes to cloud Postgres and the `/api/ingestion` sync status advances from `not_configured`.

## Commit Hash

`1500ed32e67eafa1e798fe6bfe415f85e48528c0`

## Git Tag

`phase-1-vercel-hourly-cron-config`
