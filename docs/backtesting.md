# Backtesting

The strategy backtest replays explicitly supplied snapshot states. Production defaults no longer fabricate fixture history; without supplied historical strategy states the result is empty. Tests pass synthetic states explicitly. It is designed to validate plumbing and assumptions, not to prove profitability.

Rules:

- A strategy at time T only uses data from T or earlier.
- Ranking does not use T+1 data.
- T+1 is used only for validation-style haircut and outcome simulation.
- The result reports gross ROI, net ROI, win rate, max drawdown, capital utilization, gold consumed, rejected candidates, and false-positive proxy.

The read-only `/api/backtest` endpoint returns the same summary as JSON by default and as a Markdown attachment with `format=markdown` or `format=md`.

Fixture data is intentionally small so tests work offline. Production-grade backtesting should import more historical snapshots before using the metrics for capital decisions.

## Quant signal replay

`npm run cli -- quant backtest` derives a sequence of historical market states from the current cache history. For each timestamp T, every snapshot history is truncated to prices at or before T before quant signals are generated. Signals are then evaluated against T+N prices, which keeps ranking separate from future outcomes.

The report includes win rate, average and median direction-adjusted return, drawdown, turnover, liquidity impact proxy, false-positive proxy, and by-category / by-family performance. Until Cloud Postgres history is configured, this remains a cache-backed replay rather than authoritative season-level research.

Known limitations:

- Fill model is conservative but still simplified.
- Fixture routes are synthetic examples.
- POE2 Scout daily `PriceLogs` are useful but not a true order book.
- Manual execution delay is modeled as a haircut, not a full queue simulation.
