# PoE2 Manual Arbitrage Console

MVP for PoE2 international 0.5.5, Forbidden Rites. It refreshes public market data, computes manual-only strategy candidates, explains fee and wear assumptions, and exposes the same core logic through a CLI and a Next.js dashboard.

This is not an automation or trading bot. It never clicks, places orders, reads game memory, injects code, or executes in-game actions.

## Quick Start

```bash
npm install
npm run typecheck
npm run lint
npm test
npm run build

npm run cli -- db status
npm run cli -- db status --local
npm run cli -- db preflight --local
npm run db:local:config
npm run db:local:up
npm run cli -- db migrate --dry-run --local
npm run cli -- ingestion status --format markdown
npm run cli -- sources validate --format csv
npm run cli -- data refresh --dry-run --league "Forbidden Rites" --realm poe2
npm run cli -- data refresh --league "Forbidden Rites" --realm poe2
npm run cli -- data audit
npm run cli -- phase verify --local-only --refresh-cache --include-unit-tests --format markdown
npm run cli -- phase verify --refresh-cache --include-unit-tests --format markdown
npm run cli -- deploy smoke --url https://pot.vercel.app --refresh-cache --format markdown
npm run cli -- scan --dry-run --league "Forbidden Rites" --top 20 --format markdown
npm run cli -- backtest --from 2026-06-01 --to 2026-06-07 --league "Forbidden Rites" --capital-ex 1000 --format markdown
npm run dev
```

One-command refresh plus report:

```bash
npm run cli -- report --refresh --top 20 --format markdown
```

## CLI

- `db status`: checks whether the selected Postgres target is configured, whether it is reachable, which warehouse migrations are applied, and the row-count overview when tables exist. It defaults to cloud/remote `DATABASE_URL`; add `--local` or `--db-target local` to check `POT_LOCAL_DATABASE_URL`.
- `db preflight`: prints the safe setup checklist for the selected Postgres target without applying migrations, refreshing market data, writing rows, or calling Vercel. Use `db preflight --local` to turn the current `POT_LOCAL_DATABASE_URL` blocker into the exact local commands to run next.
- `db migrate`: applies the Postgres-compatible warehouse schema for assets, hourly snapshots, exchange pairs, source health, raw samples, strategy research, quant signals, and backtests. It defaults to cloud/remote `DATABASE_URL`; add `--local` for a local research replica. Add `--dry-run` to print the local migration SQL plan without connecting or writing.
- `ingestion status`: renders the same public readiness state as `/api/ingestion`, including cache freshness, cron readiness, remote/local warehouse status, sync action items, and source statuses.
- `sources validate`: checks source health, rate policy, freshness, sample counts, and current errors. Add `--format csv` to export source status rows for spreadsheets or incident review.
- `data refresh --dry-run`: fetches and normalizes live market data, then reports the row counts and source status that would be ingested without writing local cache files or Postgres.
- `data refresh`: fetches market data, writes `data/market-state.json`, and stores raw response excerpts.
- `data refresh --persist-postgres`: refreshes data and upserts the same state into Postgres, including hourly market snapshots, exchange pairs, item history, daily market stats, raw samples, and source health. This requires `DATABASE_URL` by default; add `--local` to use `POT_LOCAL_DATABASE_URL`.
- `data backfill --from ISO --to ISO`: reconstructs hourly asset snapshot windows from cached POE2Scout history points. Add `--persist-postgres` to upsert those reconstructed `market_snapshots_hourly` rows when `DATABASE_URL` is configured. It does not fabricate historical exchange pairs.
- `data audit`: reports local cache counts, source status, snapshot hours, and optional warehouse comparison with `--remote` or `--local`, including action items for missing configuration, migrations, stale warehouses, and sync pulls.
- `sync status`: runs the same read-only cache/warehouse comparison without modifying local cache files. Add `--local` to compare against `POT_LOCAL_DATABASE_URL`; use the action items before running migrations, writes, or sync pulls.
- `sync pull --from remote`: reads the latest cloud warehouse snapshot into a local `MarketState` summary and compares it with the current cache. Use `sync pull --from local` for the local research replica. The Markdown report includes a write-safety table, row deltas, hash comparison, and the recommended next command. Review the recommended action first; add `--write --merge` to preserve local-only windows, or plain `--write` only when an intentional replacement is safe.
- `phase verify`: runs a Phase 1 verification report covering source validation, ingestion dry-run counts, migration dry-run plans, row/latest-hash/raw-sample audits, remote/local sync audits, degraded-source handling, cron readiness, and bounded Phase 1 unit evidence. Add `--local-only` while working locally to skip remote warehouse, production deployment, scheduler, deployment environment, and protected cron readiness checks while still reporting local warehouse readiness. Add `--refresh-cache` before a local checkpoint to update the ignored `data/market-state.json` cache first and include active-cache-refresh evidence without writing Postgres rows. Add `--include-unit-tests` before checkpointing to run source shape, refresh, idempotent upsert, strategy, sync, and CLI tests inside the report. Production deployment checks use `--production-url` first, then `POT_PRODUCTION_URL`, then the same non-secret `REFRESH_URL` used by the scheduler. Add `--strict` to return a non-zero exit code when any included check is blocked.
- `scan --dry-run`: generates strategy candidates from the latest current-league state. The default scanner output is baseline-only; add `--family all` to export the full research pool or `--family experimental` to review experimental routes separately. Use `--graph-max-edges` and `--graph-max-outgoing` only when route graph audit evidence shows useful candidates are being capped out. Add `--persist-postgres` to upsert strategy runs, strategies, strategy edges, and playbooks when `DATABASE_URL` is configured.
- `benchmark strategies`: compares baseline and experimental strategy families by candidate count, ROI distribution, fill risk, liquidity, false-positive proxy, and promotion/rejection recommendation. Use `--graph-max-edges` and `--graph-max-outgoing` to benchmark graph-search breadth changes against the same report evidence.
- `quant scan`: generates explainable Watch / Accumulate Candidate / Avoid / Experimental market signals from available snapshot history; `--persist-postgres` upserts signal runs when `DATABASE_URL` is configured.
- `quant backtest`: replays quant signals at T and evaluates them against later prices without using future history in the signal ranking; `--persist-postgres` stores replay runs and trades when `DATABASE_URL` is configured.
- `deploy smoke --refresh-cache`: uses `CRON_SECRET` or `POE2ARB_REFRESH_SECRET` from local env to call the protected production cron route with `force=1&persist=disabled`, then runs the read-only production smoke checks. This keeps the production UI cache fresh before the warehouse is configured.
- `backtest`: reports an empty replay until historical strategy states are explicitly supplied; it does not fabricate trades. `quant backtest` evaluates available current-league price history.
- `report --refresh`: refreshes, scans, and prints source health, strategies, and backtest summary.

Supported output formats: Markdown and JSON for all major commands; CSV for source health reports and strategy scans. Strategy scan Markdown/JSON includes baseline-vs-experimental family summaries for the candidate pool and filtered list, while the default filtered list stays on baseline opportunities until a family override is supplied. Strategy scan CSV includes gross/net ROI, expected next-hour ROI, fill probability, wear breakdown, source ids, risk reasons, abort conditions, the baseline/experimental family label, and involved asset icon URLs for spreadsheet review.

The CLI loads `.env.local` and `.env` automatically for local workflows. Database URLs are masked in `db status` output.

## Current Research Scope

Research defaults to Forbidden Rites (0.5.5). Cache reads reject older or mixed-league market states, cached strategies, and cached backtests; persisted replay history is filtered to this league. Runes of Aldur warehouse records are retained. Missing data stays empty rather than falling back to demo prices.

## Data And Storage

Default storage is local file JSON under `data/`. The code reserves `DATABASE_URL` and `POE2ARB_STORAGE` for a future Postgres/KV adapter, but this MVP does not require external secrets.

Phase 1 now includes a Postgres-compatible warehouse foundation. Run `npm run cli -- db migrate` after setting `DATABASE_URL`, then use `npm run cli -- data refresh --persist-postgres` to persist refreshed market state into the warehouse. The default dashboard cache remains local JSON or Vercel Blob so existing Vercel deployments still build without a database.

The production refresh path also supports Postgres automatically: `/api/cron/refresh` persists to Postgres when `DATABASE_URL` is configured, and skips Postgres cleanly when it is absent. Use `/api/cron/refresh?persist=required` only when you want the refresh to fail if the database is not reachable.

Cloud/remote Postgres and local research Postgres are intentionally separate:

```bash
# Cloud or Neon authority, used by Vercel and default CLI commands.
DATABASE_URL=postgresql://...
npm run cli -- db status
npm run cli -- db migrate --dry-run
npm run cli -- db migrate

# Local research replica, only used when explicitly selected.
POT_LOCAL_DATABASE_URL=postgresql://...
npm run cli -- db preflight --local
npm run db:local:config
npm run db:local:up
npm run cli -- db status --local
npm run cli -- db migrate --dry-run --local
npm run cli -- db migrate --local
npm run cli -- data refresh --persist-postgres --local
npm run cli -- sync pull --from local
```

The checked-in `docker-compose.local.yml` provides a disposable local Postgres service on `127.0.0.1:55432` for development. Use `npm run db:local:config` to validate the compose file, then `npm run db:local:up`, `npm run db:local:ps`, and `npm run db:local:down` to manage it through the project scripts. Use the commented `POT_LOCAL_DATABASE_URL` sample in `.env.example` only for the local research replica; it is not a production credential and is never used unless a CLI command is explicitly run with `--local` or `--db-target local`.

Runtime env:

```text
POE2ARB_STORAGE=file
POE2ARB_USER_AGENT=POT-MVP/0.1 contact:you@example.com
POE2ARB_REFRESH_SECRET=
DATABASE_URL=
POT_LOCAL_DATABASE_URL=
POT_PG_POOL_MAX=3
```

## Web UI

The dashboard shows source health, latest refresh, cloud/local sync status, short-term opportunities, quant signal buckets, trend/mean-reversion/volume alerts, strategy details, prediction explanations, fee/wear breakdowns, and backtest results. The scanner table defaults to baseline opportunities and includes ROI, liquidity, risk, strategy type, family, source, and freshness filters, plus a baseline-vs-experimental family summary for the current filtered list. Scanner URLs can prefill filters with `minRoiPct`, `minLiquidityScore`, `risk`, `type`, `family`, `sourceId`, and `freshness`; use `family=experimental` or `family=all` to inspect research routes outside the default main list. The scanner filter bar can submit those filters back to `/scanner` for shareable views. The refresh button calls `/api/refresh`, which refreshes data and rescans strategies only. It does not trade. The dashboard is available at `/` and `/dashboard`; `/scanner` is an alias for the same scanner workspace.

The market browser is available at `/market`. It supports category filters, search, Exalted/Divine/Chaos unit display, URL-selectable sorting by volume, price, update time, confidence, or name, current price tables, asset detail pages, source comparison, hourly price history, daily OHLC and volume history, quant signal context, raw source refs, and related strategy links from the current snapshot cache.

The quant page is available at `/quant`. It shows trend, mean-reversion, volume, relative-strength, volatility, season-phase, and cross-source disagreement signals, plus a T+1 signal replay summary. Current signals are available through `GET /api/quant`; replay metrics are available through `GET /api/quant/backtest`.

The backtest page is available at `/backtest`. It now combines the short-term strategy replay with long-term quant signal replay, including family, label, category, false-positive, liquidity-impact, and recent evaluated-trade tables. Add `?category=<category>` to drill into a quant backtest category.

The sources page is available at `/sources`. It shows adapter health, local cache audit counts, raw sample excerpts, latest strategy/backtest cache status, and public remote/local database readiness without exposing credentials.

The Web UI supports English by default and Traditional Chinese through `?lang=zh-Hant`, with navigation links preserving the selected language.

Operational status is available at `/api/ingestion`. It returns local/Blob cache counts, strategy/backtest cache status, public remote/local database migration counts, table-count overviews, and sync action items without exposing database URLs or raw connection errors.

Market APIs:

- `GET /api/strategies` with optional `top`, `pool`, `minRoiPct` or decimal `minRoi`, `minLiquidityScore`, `risk`, `type`, `family`, `sourceId`, `freshness`, and `format=markdown` or `format=csv`; `family` defaults to `baseline`, with `all` available for full-pool research exports
- `GET /api/strategies/:id` with optional `format=markdown`
- `GET /api/market` with optional `category`, `q`, and `format=markdown` or `format=csv`
- `GET /api/market/:assetId` with optional `format=markdown`
- `GET /api/market/:assetId/history` with optional `format=markdown` or `format=csv`
- `GET /api/quant` with optional `format=markdown` or `format=csv`
- `GET /api/quant/backtest` with optional `format=markdown` or `format=csv`
- `GET /api/sources` with optional `format=markdown` or `format=csv`
- `GET /api/ingestion`

## Verification

Use the commands in Quick Start. If public sources fail, the app reports degraded or empty data. It never substitutes fixture data into live research. Fixtures are supplied explicitly by tests.

See `docs/` for source policy, architecture, algorithms, backtesting, Vercel deployment notes, and the checkpoint template.
