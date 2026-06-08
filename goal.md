# POT Goal: PoE2 Market Intelligence & Strategy Console

## 1. Product Position

POT is a private GitHub-maintained PoE2 market intelligence project for the current and future leagues. It should evolve from the current MVP into a combined:

- market data warehouse,
- short-term arbitrage scanner,
- long-term quantitative analysis console,
- backtesting and strategy research workspace.

The product should feel closer to a focused trading research terminal than a marketing site. The first screen should be a real dashboard, not a landing page.

The two main product tracks are:

1. **Short-term strategy engine**
   - Use the latest available hourly/near-hourly snapshots.
   - Generate triangle, quadrilateral, 3:1 recipe, cross-source spread, and later multi-hop opportunities.
   - Present clear ROI, net ROI, fee/wear, volume, fill-risk, and execution playbook.
   - Use Divine Tendies heavily as a product and strategy reference, but do not depend on Divine Tendies API.

2. **Long-term market and quant engine**
   - Build a season-level historical database from POE2Scout and poe.ninja data.
   - Track every relevant asset over time, not only short-term arbitrage targets.
   - Analyze trend, momentum, mean reversion, volume expansion, relative strength, volatility behavior, and season-phase demand.
   - Produce explainable Watch / Accumulate Candidate / Avoid / Experimental signals.

## 2. Strategic Direction

Use **Plan C: dual-track MVP**.

```text
Phase 0: Repo, Git, checkpoint, and baseline verification
Phase 1: Postgres data foundation and full market ingestion
Phase 2: Short-term arbitrage engine upgrade
Phase 3: Market browser and historical charting
Phase 4: Long-term quant signal engine
```

The system should start collecting full market history as early as possible, even while the first visible product remains focused on short-term scanner usability.

## 3. Data Source Policy

### Primary Sources

1. **POE2Scout API**
   - Primary market data source.
   - Use for currency categories, economy categories, currency exchange pairs, uniques, gems, stackable items, history endpoints, icon URLs, and item metadata where available.
   - Treat POE2Scout as the main public data layer until a direct official API integration is approved and available.

2. **poe.ninja**
   - Secondary comparison source.
   - Use for cross-source validation, source disagreement, trend comparison, and fallback market context.
   - If endpoints are unstable, mark degraded and continue with POE2Scout.

3. **poe2db**
   - Static/reference source for 3:1 recipes, reforging, item families, and rule validation.
   - Avoid fragile page scraping unless a stable machine-readable source is confirmed.

### Reference And Future Sources

- **Divine Tendies**
  - Reference-only.
  - Use as a product, UX, and strategy benchmark.
  - Do not use its API as a core data source.

- **GGG Currency Exchange API**
  - Future optional source.
  - Requires proper access and credentials.
  - Should not block MVP delivery.

- **Official Trade Search / Fetch**
  - Do not add direct integration in this goal unless approved in a later phase.
  - First build on POE2Scout and poe.ninja.

## 4. Data Architecture

The long-term architecture should move from JSON files to Postgres-compatible storage.

```text
POE2Scout / poe.ninja / poe2db
        -> SourceAdapter
        -> Normalizer
        -> Postgres Storage
        -> Strategy Engine / Market Browser / Quant Signals / Backtest
```

### Database Authority

- Cloud Postgres/Neon is the authoritative database.
- Local Postgres is a research and development replica.
- `data/*.json` remains only for fixtures, local fallback, and export samples.
- Local data should be rebuildable from the cloud database.

### Ingestion Runtime

Use dual-mode ingestion:

- **Vercel Cron**
  - Runs hourly.
  - Writes to cloud Postgres/Neon.
  - Should be the normal production ingestion path.

- **Local CLI**
  - Runs manual refresh, local experiments, backfill, sync, audit, and research jobs.
  - Can pull missing windows from cloud to local.
  - Can compare local and remote row counts / latest hours / snapshot hashes.

### Idempotency

Every ingestion task must be idempotent.

The same source, league, realm, asset or pair, quote currency, and snapshot hour should not create duplicate records. Use upsert semantics and explicit unique keys.

### Suggested Tables

These table names are the intended direction. Exact names can be adjusted if implementation needs a cleaner schema.

```text
ingestion_runs
assets
asset_aliases
market_snapshots_hourly
exchange_pairs_hourly
item_history_hourly
daily_market_stats
source_health
raw_samples
strategy_runs
strategies
strategy_edges
strategy_playbooks
quant_signal_runs
quant_signals
backtest_runs
backtest_trades
```

### Core Entity Requirements

`assets` should cache:

- canonical asset id,
- source asset ids,
- display name,
- normalized name,
- category,
- subcategory,
- icon URL,
- metadata JSON,
- source ids,
- first seen time,
- last seen time.

`market_snapshots_hourly` should track:

- source id,
- league,
- realm,
- asset id,
- snapshot hour,
- price in Exalted,
- price in Divine,
- price in Chaos,
- volume,
- stock/supply/demand proxies,
- confidence,
- raw JSON.

`exchange_pairs_hourly` should track:

- source id,
- league,
- realm,
- from asset,
- to asset,
- snapshot hour,
- rate,
- reverse rate,
- volume,
- stock,
- gold cost if available,
- confidence,
- raw JSON.

`ingestion_runs` should track:

- run id,
- mode: cron / manual / backfill / sync / audit,
- source id,
- league,
- started at,
- finished at,
- status,
- rows inserted,
- rows updated,
- errors,
- notes.

## 5. Phase 0: Repo And Checkpoint Foundation

POT must become its own private Git repository before large feature work continues.

### Required Work

- Initialize git in `H:\AI_Apps\POT` if not already initialized.
- Create a private GitHub repository.
- Add a clean `.gitignore` for `.next`, `node_modules`, local env files, temporary output, and local-only database artifacts.
- Commit current working baseline.
- Add checkpoint documentation structure.
- Establish tag naming and verification expectations.

### Checkpoint Rules

Use:

```text
Git commit + Git tag + Markdown checkpoint document
```

Checkpoint docs live under:

```text
docs/checkpoints/
```

Each checkpoint document must include:

- checkpoint name,
- phase,
- objective,
- completed work,
- changed files,
- database migrations,
- commands run,
- verification result,
- strategy test result when relevant,
- UI/browser verification when relevant,
- known risks,
- next checkpoint,
- commit hash,
- git tag.

Suggested tags:

```text
phase-0-repo-init
phase-1-postgres-data-foundation
phase-2-shortline-arbitrage
phase-3-market-browser
phase-4-quant-signals
```

### Phase 0 Verification

Run and record:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

If `npm run build` fails because of environment or Next.js configuration, record the exact failure and fix before considering Phase 0 complete.

## 6. Phase 1: Postgres Data Foundation

Phase 1 is the highest priority after repo setup. Long-term quant work depends on collecting full history early.

### Required Work

- Add a Postgres-compatible storage layer.
- Add schema migrations.
- Support cloud Postgres/Neon through `DATABASE_URL`.
- Support local Postgres through a separate local connection string or documented `.env.local`.
- Keep file storage only as fixture/fallback/export.
- Implement full POE2Scout ingestion.
- Implement poe.ninja comparison ingestion where stable.
- Persist asset metadata and icon URLs.
- Persist hourly snapshots and exchange pairs.
- Persist ingestion runs, raw samples, and source health.
- Add CLI commands for refresh, backfill, audit, sync, and status.
- Add Vercel Cron endpoint for hourly cloud ingestion.
- Add protection for cron refresh secrets.

### Full Market Ingestion Scope

Do not limit ingestion to known arbitrage targets.

The first Postgres ingestion target should attempt to cover all POE2Scout market/economy surfaces that are publicly available and useful, including:

- currency categories,
- exchange pairs,
- uniques,
- gems,
- stackable categories,
- crafting currencies,
- omens,
- runes,
- essences,
- fragments,
- catalysts,
- breach-related assets,
- item history endpoints where available,
- daily stats where available.

The strategy engine may use a filtered subset, but the database should preserve the broader market.

### Local/Remote Sync

Because the local Windows machine may be offline, cloud Postgres/Neon is authoritative.

Local CLI should eventually support workflows like:

```bash
npm run cli -- db status
npm run cli -- data refresh --mode manual
npm run cli -- data backfill --from 2026-06-08 --to 2026-06-09
npm run cli -- sync pull --from remote
npm run cli -- data audit --local --remote
```

Exact command names can change, but the capabilities should exist.

### Phase 1 Tests

Add tests for:

- migration application,
- asset normalization,
- idempotent upsert,
- repeated ingestion of the same hour,
- raw sample persistence,
- source health persistence,
- local/remote audit logic with fixtures,
- POE2Scout response shape changes using fixture samples.

## 7. Phase 2: Short-Term Arbitrage Engine

Phase 2 upgrades POT from simple scanner to a serious short-term strategy engine.

### Baseline Strategy

Build a Divine Tendies-style triangle arbitrage baseline without using Divine Tendies API.

The baseline should:

- use POE2Scout exchange and market data,
- use the latest available hourly/near-hourly snapshot,
- compare route-implied pricing against base exchange rates,
- calculate gross ROI and net ROI,
- estimate gold cost,
- estimate fill risk,
- estimate volume/capacity constraints,
- handle integer quantities and rounding loss,
- output a clear route playbook.

### Required Strategy Families

Implement or preserve:

1. **Triangle arbitrage**
   - A -> B -> C -> A.
   - Primary short-term baseline.

2. **Quadrilateral arbitrage**
   - A -> B -> C -> D -> A.
   - Show separately from triangle strategies if needed.

3. **3:1 recipe arbitrage**
   - Use poe2db/static rules plus market prices.
   - Output input purchase, crafting step, output sale, net ROI.

4. **Cross-source spread**
   - Compare POE2Scout category prices, POE2Scout exchange-implied prices, and poe.ninja where available.
   - Treat source disagreement as both opportunity and risk.

5. **Experimental multi-hop strategies**
   - Allow further exploration of k-hop routes, constrained graph search, best-route search, and capital-aware route search.
   - Keep experimental strategies separate from the main opportunity list until tested.

### Graph Strategy Architecture

Refactor strategy internals toward a graph-oriented module. Suggested structure:

```text
src/lib/strategies/graph/
  graphTypes.ts
  buildExchangeGraph.ts
  cycleSearch.ts
  routePricing.ts
  executionPlan.ts
  dedupe.ts
  filters.ts
  benchmarks.ts
```

The implementation should not be locked to one algorithm. It should support research and comparison of:

- brute-force triangle enumeration,
- constrained 4-cycle enumeration,
- limited k-hop cycle search,
- best route search,
- liquidity-aware path search,
- capital-size-aware route evaluation,
- spread persistence filters,
- source disagreement filters.

### Strategy Output Requirements

Each strategy should include:

- strategy type,
- baseline or experimental label,
- route,
- involved assets and icons where possible,
- source refs,
- data timestamp,
- gross ROI,
- net ROI,
- expected net ROI next hour,
- gold cost,
- slippage/wear breakdown,
- stale data cost,
- source disagreement cost,
- volatility cost,
- volumeMin or lowest-leg capacity,
- max recommended size,
- fill-risk estimate,
- risk reasons,
- playbook,
- abort conditions.

### Playbook Requirements

Every short-term route should be readable as a sequence:

```text
Step 1: pay X, receive A
Step 2: pay A, receive B
Step 3: pay B, receive C
Step 4: close back into base currency
```

It should also show:

- expected input amount,
- expected output amount,
- dust or rounding loss,
- total gold cost,
- final expected profit,
- reason to reject the route.

### Strategy Research And Benchmarking

New strategies should be developed as research hypotheses.

For each non-baseline strategy, record:

- hypothesis,
- expected edge,
- benchmark baseline,
- candidate count,
- net ROI distribution,
- false-positive proxy,
- fill risk,
- liquidity profile,
- drawdown if backtested,
- data freshness sensitivity,
- reason to promote or reject.

Do not collapse experimental results into the main strategy ranking until tested against the baseline.

### Phase 2 Tests

Strategy tests must cover:

- route product math,
- gross ROI and net ROI,
- gold fee and wear deductions,
- stale data penalty,
- source disagreement penalty,
- volatility penalty,
- integer quantity rounding,
- volumeMin and max size,
- triangle cycle validity,
- quadrilateral cycle validity,
- duplicate cycle removal,
- no look-ahead in backtests,
- playbook consistency with route edges,
- experimental-vs-baseline comparison output.

## 8. Phase 3: Market Browser And Historical Charts

Phase 3 turns POT into a market browsing and research UI, inspired by POE2Scout but integrated with the POT database.

### Required Pages

```text
/dashboard
/scanner
/market
/market/[assetId]
/quant
/backtest
/sources
```

Exact route names can change if the existing Next.js structure suggests cleaner naming.

### Dashboard

The dashboard should show:

- source health,
- latest ingestion time,
- cloud/local sync status,
- short-term Top opportunities,
- trend/momentum movers,
- mean reversion candidates,
- volume expansion alerts,
- Watch / Accumulate Candidate / Avoid summaries,
- backtest summary,
- ingestion errors.

### Scanner

The scanner should show:

- triangle strategies,
- quadrilateral strategies,
- 3:1 recipe strategies,
- cross-source spread strategies,
- experimental strategies,
- filters by ROI, risk, liquidity, strategy type, source, and freshness,
- strategy detail panel with playbook and risk breakdown.

The scanner UI can heavily reference Divine Tendies for clarity and interaction patterns.

### Market Browser

The market browser should support:

- category navigation,
- search,
- item icons,
- current price,
- Exalted / Divine / Chaos display switch,
- raw hourly chart,
- daily OHLC chart,
- volume chart,
- unique items,
- currency categories,
- gems,
- stackable assets,
- base items where POE2Scout provides enough data.

The market UI can reference POE2Scout's category navigation, item detail, and Raw/Daily chart model.

### Asset Detail

Each asset page should show:

- icon,
- canonical name,
- category,
- current price,
- price in Exalted / Divine / Chaos,
- latest volume/liquidity proxy,
- recent hourly chart,
- daily OHLC/volume chart,
- source comparison,
- quant signals,
- related strategies,
- raw source refs.

### UI Style

Use a dark, dense, tool-focused UI.

Avoid:

- landing-page layout,
- oversized marketing hero,
- decorative gradients/orbs,
- card-inside-card patterns,
- vague explanatory filler.

Prioritize:

- tables,
- charts,
- compact panels,
- icons,
- source timestamps,
- precise labels,
- strategy details.

## 9. Phase 4: Long-Term Quant Signals

Phase 4 builds a signal library on top of the historical Postgres database.

Do not reduce long-term analysis to only mean reversion. Mean reversion is one signal family among several.

### First Signal Families

1. **Trend / Momentum**
   - N-hour and N-day trend.
   - Moving average slope.
   - Short MA vs long MA.
   - Breakout above recent high.
   - Consecutive higher highs/lows.

2. **Mean Reversion**
   - Distance from moving average.
   - Z-score.
   - Historical percentile.
   - Low-price signal only if liquidity remains acceptable.

3. **Volume Expansion**
   - Price increase with volume expansion.
   - Volume spike with stable price.
   - Volume collapse warning.
   - Distinguish real movement from low-volume noise.

4. **Relative Strength**
   - Asset strength vs Divine.
   - Asset strength vs Chaos.
   - Asset strength vs Exalted.
   - Distinguish nominal Exalted price increase from real purchasing-power increase.

5. **Volatility Compression / Breakout**
   - Narrow range periods.
   - Breakout after compression.
   - High-volatility risk penalty.

6. **Season Phase**
   - Early/mid/late league behavior.
   - Crafting currency demand.
   - Omen and perfect currency demand.
   - High-end unique and gem demand.
   - Base currency purchasing power shifts.

7. **Cross-Source Disagreement**
   - POE2Scout vs poe.ninja divergence.
   - Treat divergence as opportunity or risk depending on liquidity and persistence.

### Signal Labels

Use these result buckets:

```text
Watch
Accumulate Candidate
Avoid / Distribution Risk
Experimental
```

The UI should explain why each asset received the signal.

### Quant Backtesting

Add backtesting for long-term signals:

- signal generated at T,
- evaluate over T+N hours or days,
- no future data in ranking,
- report win rate,
- average return,
- median return,
- drawdown,
- turnover,
- liquidity impact proxy,
- false-positive proxy,
- by-category performance.

## 10. Reports, CLI, And API

The CLI should remain a first-class interface.

Keep and expand these command groups:

```bash
npm run cli -- sources validate
npm run cli -- data refresh
npm run cli -- data backfill
npm run cli -- data audit
npm run cli -- sync pull
npm run cli -- scan
npm run cli -- backtest
npm run cli -- quant scan
npm run cli -- report
```

Exact command names may change, but the capabilities should be preserved.

All major commands should support at least JSON and Markdown output. Strategy scans should also support CSV export where useful.

The Web API should expose:

- source health,
- ingestion status,
- latest strategies,
- strategy detail,
- market assets,
- asset history,
- quant signals,
- backtest summaries,
- cron refresh.

## 11. Verification Requirements

### Base Verification

Run before every phase checkpoint:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

### Data Verification

Required for Phase 1 and later:

- source validation,
- ingestion dry run,
- Postgres migration test,
- idempotent upsert test,
- row count audit,
- latest snapshot audit,
- raw sample audit,
- local/remote sync audit,
- degraded source handling.

### Strategy Verification

Required for Phase 2 and later:

- unit tests for math,
- fixture tests for each strategy family,
- route cycle tests,
- duplicate route tests,
- playbook tests,
- fee/wear tests,
- liquidity filter tests,
- no-look-ahead backtest tests,
- baseline vs experimental comparison tests.

### UI Verification

Required for Phase 3 and later:

- dashboard loads,
- scanner loads,
- market browser loads,
- asset detail loads,
- charts render with real or fixture data,
- icons render,
- text does not overlap,
- empty/degraded states render,
- Vercel build passes.

## 12. Done When

### Phase 0 Done

- POT is an independent git repository.
- Private GitHub repository is configured.
- Baseline commit exists.
- Checkpoint document exists.
- Phase tag exists.
- typecheck/lint/test/build are recorded.

### Phase 1 Done

- Postgres schema exists.
- Cloud Postgres/Neon connection works.
- Local Postgres workflow is documented.
- POE2Scout full ingestion persists assets, snapshots, pairs, icons, and raw samples.
- poe.ninja comparison source is implemented or cleanly degraded.
- Vercel Cron can run protected hourly ingestion.
- Local CLI can audit and sync from remote.
- Duplicate hourly ingestion does not create duplicate rows.

### Phase 2 Done

- Divine Tendies-style triangle baseline is implemented.
- Quadrilateral strategies are implemented.
- 3:1 and cross-source strategies remain supported.
- Experimental strategy namespace exists.
- Playbooks are clear and route-consistent.
- Fee/wear/ROI/fill-risk/volume calculations are tested.
- Baseline and experimental strategies can be compared.

### Phase 3 Done

- Dashboard is useful as the first screen.
- Scanner has strategy detail and filters.
- Market browser supports categories, search, icons, and history charts.
- Asset detail pages show price, volume, sources, signals, and related strategies.
- UI works with degraded data sources.

### Phase 4 Done

- Trend, mean reversion, volume expansion, relative strength, volatility, and season-phase signals exist.
- Signals are explainable.
- Watch / Accumulate Candidate / Avoid / Experimental buckets exist.
- Long-term signal backtesting exists.
- Quant dashboard shows current and historical signal behavior.

## 13. Stop Rules

Stop and ask before continuing if:

- a required credential, token, secret, or account permission is missing;
- a data source clearly forbids the needed automated access;
- a strategy cannot be traced back to source data and calculation steps;
- a backtest uses future data for ranking;
- a change would require a major architecture decision not covered by this goal;
- production deployment would expose secrets or unprotected refresh endpoints.

## 14. Current Baseline Notes

As of this goal rewrite, the current POT project is a Next.js + TypeScript MVP with:

- CLI entrypoint in `src/cli/index.ts`,
- shared core logic under `src/lib`,
- file JSON storage under `data/`,
- POE2Scout adapter,
- poe.ninja degraded-safe adapter,
- poe2db static reference adapter,
- recipe, cross-source, triangle/multi-hop strategy scanners,
- simple prediction score,
- fixture-based backtest,
- dashboard UI,
- passing typecheck, lint, and unit tests in the latest scan.

The next implementation work should begin with Phase 0 and Phase 1 rather than adding more UI-only features on top of file JSON storage.
