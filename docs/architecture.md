# Architecture

The repository is a TypeScript-first Next.js App Router project.

```text
src/
  app/              Next.js pages and API routes
  cli/              Node/tsx CLI entrypoint
  components/       dashboard and detail UI
  lib/
    sources/        SourceAdapter implementations and registry
    market/         units, liquidity, fees, wear, snapshot helpers
    strategies/     3:1, cross-source flip, triangular and multi-hop scanners
    prediction/     EWMA, momentum, volatility, persistence scoring
    simulation/     dry-run and backtest engines
    reports/        markdown, json, csv output
    storage/        local file store
```

Core logic lives in `src/lib`, so CLI, API routes, tests, and server-rendered UI all call the same code. Page components do not contain strategy math.

Data flow:

1. `SourceAdapter.refresh()` validates and fetches source data.
2. `refreshMarketData()` merges snapshots, exchange edges, raw samples, source health, and static recipe rules.
3. `saveMarketState()` writes local JSON.
4. `runDryRun()` scans strategies from the latest state.
5. `runBacktest()` replays historical fixture states or stored snapshots.
6. CLI and Web UI render the same `Strategy` and `BacktestResult` schemas.

Failure model:

- One failed source returns `degraded`.
- All failed live market sources can fall back to fixture data for local tests and UI.
- No source failure triggers trading, automation, or private credential requests.
