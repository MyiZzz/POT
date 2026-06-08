# PoE2 Manual Arbitrage Console

MVP for PoE2 international 0.5, Return of the Ancients / Runes of Aldur. It refreshes public market data, computes manual-only strategy candidates, explains fee and wear assumptions, and exposes the same core logic through a CLI and a Next.js dashboard.

This is not an automation or trading bot. It never clicks, places orders, reads game memory, injects code, or executes in-game actions.

## Quick Start

```bash
npm install
npm run typecheck
npm run lint
npm test
npm run build

npm run cli -- sources validate
npm run cli -- data refresh --league "Runes of Aldur" --realm poe2
npm run cli -- scan --dry-run --league "Runes of Aldur" --top 20 --format markdown
npm run cli -- backtest --from 2026-06-01 --to 2026-06-07 --league "Runes of Aldur" --capital-ex 1000 --format markdown
npm run dev
```

One-command refresh plus report:

```bash
npm run cli -- report --refresh --top 20 --format markdown
```

## CLI

- `sources validate`: checks source health, rate policy, freshness, sample counts, and current errors.
- `data refresh`: fetches market data, writes `data/market-state.json`, and stores raw response excerpts.
- `scan --dry-run`: generates strategy candidates from the latest state or fixture fallback.
- `backtest`: replays fixture/snapshot history without look-ahead ranking.
- `report --refresh`: refreshes, scans, and prints source health, strategies, and backtest summary.

Supported output formats: Markdown and JSON for all major commands; CSV for strategy scans.

## Data And Storage

Default storage is local file JSON under `data/`. The code reserves `DATABASE_URL` and `POE2ARB_STORAGE` for a future Postgres/KV adapter, but this MVP does not require external secrets.

Runtime env:

```text
POE2ARB_STORAGE=file
POE2ARB_USER_AGENT=POT-MVP/0.1 contact:you@example.com
POE2ARB_REFRESH_SECRET=
DATABASE_URL=
```

## Web UI

The dashboard shows source health, last refresh, dry-run strategies, strategy details, prediction explanations, fee/wear breakdowns, and backtest results. The refresh button calls `/api/refresh`, which refreshes data and rescans strategies only. It does not trade.

The Web UI supports English by default and Traditional Chinese through `?lang=zh-Hant`, with navigation links preserving the selected language.

## Verification

Use the commands in Quick Start. If public sources fail, the app degrades and uses fixture data for tests and UI continuity.

See `docs/` for source policy, architecture, algorithms, backtesting, and Vercel deployment notes.
