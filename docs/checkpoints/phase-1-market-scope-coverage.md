# Checkpoint: phase-1-market-scope-coverage

## Phase

Phase 1: Postgres Data Foundation

## Objective

Make Phase 1 verification prove broad POE2Scout market coverage instead of only proving aggregate row counts.

## Completed Work

- Added `market_scope_coverage` to Phase 1 verification reports.
- The CLI verifier now records required POE2Scout category coverage, observed category counts, exchange pairs, item history rows, daily stats, and raw samples.
- Missing baseline categories are warnings when broad market evidence still exists.
- Missing exchange, history, daily stat, or raw sample evidence remains blocked.
- Updated deployment docs with the market scope coverage semantics.
- Added unit coverage for passing, warning, and blocked market scope outcomes.

## Changed Files

- `docs/checkpoints/phase-1-market-scope-coverage.md`
- `docs/deployment.md`
- `src/cli/index.ts`
- `src/lib/ingestion/phase1Verification.ts`
- `tests/unit/phaseVerification.test.ts`

## Runtime Data Updated

The final verifier run refreshed the active market cache through `--refresh-cache`.

- Cache status: `fresh`
- Cache age: 1 minute
- Postgres rows written: no
- Tracked repository data files changed: no

## Database Migrations

None.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/phaseVerification.test.ts tests/unit/cli.test.ts
npm.cmd --silent run typecheck
git diff --check
npm.cmd --silent run lint
npm.cmd --silent run cli -- phase verify --refresh-cache --production-url https://pot-puce-seven.vercel.app --proxy http://127.0.0.1:7890 --include-unit-tests --format json
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --refresh-cache --production-url https://pot-puce-seven.vercel.app --proxy http://127.0.0.1:7890 --include-unit-tests --format json
```

## Verification Result

- Targeted unit tests passed: 2 files, 13 tests.
- Typecheck passed.
- Lint passed.
- `git diff --check` passed.
- Full unit suite passed: 15 files, 146 tests.
- Production build passed.
- Final Phase verifier with cache refresh, market scope coverage, backfill preview, and production evidence: 15 pass, 1 warning, 3 blocked.
- `market_scope_coverage` passed.
- `backfill_preview` passed.
- `production_deployment_smoke` was warning because production endpoints responded but Phase 1 still has production blockers.
- Remaining Phase verifier blockers: `remote_sync_audit`, `local_sync_audit`, and `cron_readiness`.

## Data Verification

- Final Phase verifier generated at: `2026-06-11T10:49:23.517Z`.
- Required categories: 24.
- Present required categories: 24.
- Missing required categories: none.
- Total categories observed: 24.
- Top categories: `armour:226`, `runes:141`, `weapon:91`, `accessory:85`, `essences:82`, `currency:76`, `lineagesupportgems:75`, `ritual:50`, `uncutgems:42`, `expedition:32`.
- Market snapshots: 1129.
- Exchange pairs: 3030.
- Item history rows: 7545.
- Daily market stats: 7545.
- Raw samples: 29.
- Production Phase 1 blockers: `DATABASE_URL`, `remote sync not_configured`, `local sync not_configured`, and `Vercel Pro plan for hourly cron`.

## Strategy Test Result

Not applicable. Strategy logic was not changed.

## UI / Browser Verification

No UI code changed.

## Production Deployment Verification

To be recorded after the connected Vercel production deployment completes.

## Known Risks

- POE2Scout category availability can vary by league and transient API responses. The verifier records missing baseline categories as warnings when core exchange/history/daily evidence remains present.
- Cloud Postgres remains unavailable until `DATABASE_URL` is configured.
- Local Postgres sync remains unavailable until `POT_LOCAL_DATABASE_URL` is configured.
- Vercel hourly cron remains plan-limited unless the project is upgraded or the GitHub Actions fallback remains configured.

## Next Checkpoint

Configure or validate the production Postgres path, then rerun `db migrate`, persisted refresh, remote sync audit, and `deploy smoke --require-phase-ready`.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-market-scope-coverage-prod`
