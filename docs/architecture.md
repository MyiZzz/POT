# Architecture

The repository is a TypeScript-first Next.js App Router project.

```text
src/
  app/              Next.js pages and API routes, including dashboard/scanner aliases, sources, market, quant, and backtest
  cli/              Node/tsx CLI entrypoint
  components/       dashboard and detail UI
  lib/
    sources/        SourceAdapter implementations and registry
    market/         units, liquidity, fees, wear, snapshot helpers
    market/browser  asset summaries, category filters, source comparison, history helpers
    market/assetResearch  asset detail aggregation across market, quant, source refs, and strategies
    quant/          explainable market signal families, no-look-ahead replay, and reports
    strategies/     3:1, cross-source flip, triangular and multi-hop scanners
    prediction/     EWMA, momentum, volatility, persistence scoring
    simulation/     dry-run and backtest engines
    reports/        markdown, json, csv output
    storage/        local file and Vercel Blob cache
    db/             Postgres schema, migrations, warehouse upserts, history backfill, pull/rebuild, audits
```

Core logic lives in `src/lib`, so CLI, API routes, tests, and server-rendered UI all call the same code. Page components do not contain strategy math.

Data flow:

1. `SourceAdapter.refresh()` validates and fetches source data.
2. `refreshMarketData()` merges snapshots, exchange edges, raw samples, source health, and static recipe rules.
3. `saveMarketState()` writes local JSON or Vercel Blob cache for the dashboard.
4. `persistMarketStateToPostgres()` can upsert the same state into the Phase 1 warehouse when `DATABASE_URL` is configured, including assets, hourly snapshots, exchange pairs, item history, daily market stats, raw samples, and source health. The production cron path calls this automatically in `auto` mode.
5. `data backfill` can reconstruct historical asset snapshot windows from cached source history points and upsert them to `market_snapshots_hourly`, `item_history_hourly`, and `daily_market_stats` when Postgres is configured.
6. `pullMarketStateFromPostgres()` can rebuild a local `MarketState` from the remote warehouse once Cloud Postgres is configured.
7. `runDryRun()` scans strategies from the latest state; `scan --persist-postgres` can persist strategy runs, candidate payloads, step edges, playbooks, and abort conditions to the strategy warehouse tables.
8. `runBacktest()` replays explicitly supplied historical states; absent history produces an empty result.
9. Market browser pages and APIs summarize the same latest `MarketState` into category tables and asset detail views, then enrich asset details with quant signals, volume history, raw source refs, and related strategies.
10. `/sources` renders source health, local cache audit counts, raw samples, and redacted warehouse readiness from the same state and ingestion status helpers.
11. CLI and Web UI render the same `Strategy`, `BacktestResult`, and quant report schemas.

Postgres is the intended authoritative long-term store. The current warehouse foundation creates idempotent unique keys for source, league, realm, asset or pair, and snapshot hour. Local JSON/Blob remains a current-league cache rather than the long-term historical database.

Failure model:

- One failed source returns `degraded`.
- Failed live sources remain degraded or empty; research never falls back to fixture data.
- Missing `DATABASE_URL` disables Postgres commands but does not break local scans, tests, or Vercel builds.
- `/api/ingestion` redacts database URLs and raw connection errors while still reporting whether the warehouse is configured, reachable, and migrated.
- No source failure triggers trading, automation, or private credential requests.
