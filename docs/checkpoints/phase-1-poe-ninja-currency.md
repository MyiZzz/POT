# Checkpoint: phase-1-poe-ninja-currency

## Phase

Phase 1: Postgres Data Foundation

## Objective

Restore poe.ninja as a usable secondary comparison source for PoE2 currency data while keeping unsupported item endpoints degraded instead of blocking ingestion.

## Completed Work

- Updated the poe.ninja adapter to call the current PoE2 exchange overview endpoint with required `league` and `type=Currency` query parameters.
- Added support for the current poe.ninja response shape: `lines`, `items`, and `core.rates`.
- Normalized poe.ninja currency rows into market snapshots with item names, details ids, icon URLs, Exalted/Divine/Chaos prices, volume proxy, and raw source price fields.
- Kept poe.ninja safely degraded when the exchange overview query fails or returns no usable rows.
- Added unit coverage for the successful current endpoint contract and degraded failure path.

## Changed Files

- `src/lib/sources/poeNinja.ts`
- `tests/unit/sources.test.ts`

## Database Migrations

None. This checkpoint only improves source ingestion normalization.

## Commands Run

```bash
npm.cmd test -- tests/unit/sources.test.ts
npm.cmd run typecheck
npm.cmd --silent run cli -- sources validate --format json
npm.cmd --silent run cli -- data refresh --dry-run --format json
npm.cmd --silent run cli -- phase verify --include-unit-tests --format json
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- src/lib/sources/poeNinja.ts tests/unit/sources.test.ts | Select-String -Pattern 'DATABASE_URL=|CRON_SECRET=|POSTGRES://|postgres://|eyJ|sk-|BEGIN .*PRIVATE|PRIVATE KEY|VERCEL_TOKEN' -CaseSensitive
```

## Verification Result

- Targeted source tests passed: 1 file and 16 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Live `sources validate` reported poe.ninja `ok` with 49 sample rows.
- `data refresh --dry-run --format json` reported 1129 market snapshots, 29 raw samples, and source statuses `poe2scout: degraded`, `poe_ninja: ok`, `poe2db: ok`.
- `phase verify --include-unit-tests --format json` reported 9 pass, 0 warning, and 3 blocked.
- Source validation evidence in the Phase 1 report included `poe_ninja: ok`.
- Lint passed with `eslint . --max-warnings=0`.
- Full test suite passed: 10 files and 99 tests.
- Production build passed and generated all current app and API routes.
- `git diff --check` passed with only Windows LF-to-CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values in the implementation diff.

## Data Verification

- The live poe.ninja exchange endpoint `https://poe.ninja/poe2/api/economy/exchange/current/overview?league=Runes+of+Aldur&type=Currency` returned usable data.
- poe.ninja now contributes normalized currency snapshots to the dry-run market state.
- POE2Scout remains the primary source and poe.ninja remains a secondary comparison source.
- Remote warehouse sync remains blocked because `DATABASE_URL` is not configured.
- Local warehouse sync remains blocked because `POT_LOCAL_DATABASE_URL` is not configured.
- Protected hourly cron readiness remains blocked by missing production database configuration and the Vercel hourly cron plan requirement.

## Strategy Test Result

Not strategy-specific. Existing strategy, dashboard, market browser, quant, refresh, source, Vercel config, and Phase 1 verification tests passed as part of the full suite.

## UI / Browser Verification

No UI change. `npm.cmd run build` verified the app and API route graph compiles.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- poe.ninja item/stash endpoints were not promoted because the tested PoE2 stash item endpoint variants returned 404; this checkpoint only restores currency comparison coverage.
- Live connected warehouse checks remain unverified until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.
- Hourly Vercel Cron remains blocked by the current deployed cron schedule and plan capability.

## Next Checkpoint

After database credentials are available, persist the improved POE2Scout plus poe.ninja dry-run state to Postgres and verify remote/local sync freshness and snapshot hash parity.

## Commit Hash

Recorded by the git commit and production tag for this checkpoint.

## Git Tag

`phase-1-poe-ninja-currency-prod`
