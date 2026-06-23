# Algorithms

## Shared Output Contract

Every strategy includes:

- source refs with source id, timestamp, asset, price field, and price in Exalted
- gross profit and gross ROI
- gold fee estimate
- slippage wear
- stale data wear
- source disagreement wear
- volatility wear
- net profit and net ROI
- prediction score
- fill probability estimate
- risk reasons
- manual execution checklist

## Fee And Wear Model

```text
gross_profit_ex = expected_sell_value_ex - expected_buy_cost_ex
gold_cost_ex_equivalent = gold_cost * gold_to_ex_rate
slippage_wear_ex = trade_value_ex * slippage_bps / 10000
stale_data_wear_ex = trade_value_ex * stale_bps / 10000
source_disagreement_wear_ex = trade_value_ex * disagreement_bps / 10000
volatility_wear_ex = trade_value_ex * volatility_bps / 10000
net_profit_ex = gross_profit_ex - total_wear_ex
net_roi = net_profit_ex / capital_required_ex
```

Gold conversion is configurable. The default is visible and conservative, not a claim about exact live game fees.

## 3:1 Recipe Arbitrage

The scanner builds candidates only when names clearly imply adjacent 3:1 families, such as `Lesser X -> X`, `X -> Greater X`, or `Greater X -> Perfect X`. It requires both input and output market prices, then applies all wear components.

## Cross-Currency Flip

The scanner compares price estimates for the same asset across source endpoints, such as POE2 Scout category prices versus exchange-pair relative prices, or POE2 Scout versus poe.ninja when available. It treats high disagreement as both the opportunity source and a risk cost.

## Graph Routes: Triangular, Quadrilateral, And Multi-Hop

Exchange pairs form a graph:

```text
node = currency or stackable asset
edge = manual conversion direction
rate = estimated output per input after pair-level fee haircut
capacity = observed volume/stock proxy
```

The graph strategy module currently has separate steps for:

- graph construction and edge filtering
- directed simple-cycle search
- integer execution planning with per-leg output rounding and dust estimates
- route product, capacity, liquidity, and freshness pricing

The scanner promotes 3-hop cycles as `triangular` baseline candidates, 4-hop cycles as explicit `quadrilateral` candidates, and reserves 5-hop cycles for `multi_hop` experimental candidates. It does not use generic negative-cycle detection yet because current source capacity and stale-data penalties matter more than exhaustive graph search.

Graph-route playbooks now size each route into whole visible units, floor each expected output leg, expose structured expected output and dust fields on route steps, estimate dust in Exalted value, and subtract that rounding loss from net profit. A candidate is rejected if a leg would round below one output unit. The strategy table keeps `roundingLossEx` separate from wear so route math remains traceable.

## Strategy Benchmarking

`npm run cli -- benchmark strategies` compares the current candidate set across strategy families. The read-only `/api/strategies/benchmark` endpoint exposes the same report as JSON by default, Markdown with `format=markdown` or `format=md`, and CSV with `format=csv`.

The benchmark keeps baseline families and experimental families separate, and the scanner's main list defaults to baseline so research-only routes do not mix into the primary opportunity ranking until a user explicitly selects `family=experimental` or `family=all`:

- baseline: `recipe_3_to_1`, `cross_currency_flip`, `triangular`
- experimental: `quadrilateral`, `multi_hop`

It reports candidate count, net ROI min/median/max, average fill probability, average liquidity, high-risk share as a false-positive proxy, and a promotion/watch/reject recommendation. Experimental families are not promoted into baseline status by ROI alone; they must be close to the triangular baseline and also pass liquidity, fill-risk, and high-risk thresholds.

## Prediction

The model is transparent and deliberately simple:

- EWMA price trend
- 1h/short-window momentum proxy
- volatility
- spread persistence
- source agreement
- liquidity score
- freshness
- net ROI after wear

The score is not a promise of profit. It ranks manual candidates and explains risk reasons.
