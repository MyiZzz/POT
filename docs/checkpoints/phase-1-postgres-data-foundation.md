# Checkpoint: phase-1-postgres-data-foundation

## Phase

Phase 1: Postgres data foundation.

## Objective

Move POT from file-only market snapshots toward an idempotent Postgres-compatible market warehouse while preserving the existing local/Vercel cache path.

## Completed Work

- Added a Postgres schema migration for ingestion runs, assets, aliases, hourly market snapshots, hourly exchange pairs, item history, daily stats, source health, raw samples, strategies, quant signals, and backtests.
- Added idempotent unique keys for hourly market snapshots and exchange pairs.
- Added CLI env loading for `.env.local` and `.env` so local DB/Blob workflows can use the same env files as Next.
- Added `db status`, `db migrate`, `data audit`, and `data refresh --persist-postgres`.
- Added market-state-to-warehouse row normalization, raw sample hashing, and local cache audit helpers.
- Kept default file/Blob cache behavior unchanged when `DATABASE_URL` is absent.
- Added unit tests for migration definitions, hourly key normalization, asset dedupe, raw sample hashing, and local audit counts.
- Updated README, architecture, deployment docs, `.env.example`, and `.gitignore`.

## Changed Files

- `.env.example`
- `.gitignore`
- `README.md`
- `docs/architecture.md`
- `docs/deployment.md`
- `goal.md`
- `package.json`
- `package-lock.json`
- `src/cli/index.ts`
- `src/lib/db/audit.ts`
- `src/lib/db/client.ts`
- `src/lib/db/index.ts`
- `src/lib/db/marketRows.ts`
- `src/lib/db/migrations.ts`
- `src/lib/db/postgresStore.ts`
- `src/lib/db/schema.ts`
- `tests/unit/db.test.ts`

## Database Migrations

- `0001_postgres_foundation`: creates the Phase 1 warehouse schema.

Local verification did not apply the migration to a live database because `DATABASE_URL` was not configured in the local CLI environment.

## Commands Run

```bash
npm install pg
npm install -D @types/pg
npm install dotenv
npm run typecheck
npm test
npm run lint
npm run cli -- db status --format json
npm run cli -- data audit --format json
npm run cli -- sources validate --format json
npm run cli -- data refresh --league "Runes of Aldur" --realm poe2 --format markdown
npm run cli -- scan --dry-run --top 5 --format markdown
npm run cli -- backtest --from 2026-06-01 --to 2026-06-07 --capital-ex 1000 --format markdown
npm run build
```

## Verification Result

- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm test`: passed, 5 files and 14 tests.
- `npm run build`: passed with Next.js 16.2.7.
- `db status`: passed; reported `DATABASE_URL` unconfigured and `0001_postgres_foundation` pending.
- `data audit`: passed; local cache reported 549 assets, 385 market snapshots, 1400 exchange pairs, and 14 raw samples.
- `sources validate`: passed with POE2Scout `ok`, poe2db `ok`, poe.ninja `degraded`, and reference-only sources isolated.
- `data refresh`: passed; saved 385 market snapshots, 1400 exchange edges, and 14 raw samples.

## Strategy Test Result

- `scan --dry-run --top 5`: passed and returned 5 manual-only opportunities.
- `backtest --from 2026-06-01 --to 2026-06-07`: passed with total net ROI 3.7%, win rate 100.0%, and max drawdown 0.0% on the fixture/snapshot model.

## UI / Browser Verification

`npm run build` passed and generated:

- `/`
- `/backtest`
- `/strategies/[id]`
- `/api/backtest`
- `/api/cron/refresh`
- `/api/refresh`
- `/api/sources`
- `/api/strategies`

No Playwright/browser screenshot pass was run in this checkpoint.

## Known Risks

- Cloud Postgres/Neon connectivity is not verified because no local `DATABASE_URL` was available.
- `db migrate` and `data refresh --persist-postgres` still require live DB verification before Phase 1 can be considered complete.
- npm audit reports 2 moderate vulnerabilities; no forced dependency upgrade was applied.
- poe.ninja endpoints returned HTTP 400 validation errors and remain degraded-safe.
- The warehouse upsert path uses simple per-row inserts for correctness first; batching can be optimized after live DB verification.

## Next Checkpoint

Verify a real cloud Postgres/Neon connection, apply `0001_postgres_foundation`, run repeated idempotent refreshes, and compare local/remote row counts and latest snapshot hours.

## Commit Hash

Implementation commit: `13996b6163ddfb16718324c89f438d3787d0a55a`

## Git Tag

`phase-1-postgres-data-foundation`
