# Backtesting

The MVP backtest replays fixture and stored snapshot states. It is designed to validate plumbing and assumptions, not to prove profitability.

Rules:

- A strategy at time T only uses data from T or earlier.
- Ranking does not use T+1 data.
- T+1 is used only for validation-style haircut and outcome simulation.
- The result reports gross ROI, net ROI, win rate, max drawdown, capital utilization, gold consumed, rejected candidates, and false-positive proxy.

Fixture data is intentionally small so tests work offline. Production-grade backtesting should import more historical snapshots before using the metrics for capital decisions.

Known limitations:

- Fill model is conservative but still simplified.
- Fixture routes are synthetic examples.
- POE2 Scout daily `PriceLogs` are useful but not a true order book.
- Manual execution delay is modeled as a haircut, not a full queue simulation.
