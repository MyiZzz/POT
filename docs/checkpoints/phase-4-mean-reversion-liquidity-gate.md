# Phase 4 Mean Reversion Liquidity Gate Checkpoint

- date: 2026-06-23
- code commit: 1ac7166840e164bd7c8ad7f5d3d6f68f3c53cc71
- objective: make mean-reversion signals include historical percentile, distance from moving average, and an explicit liquidity gate so low-price candidates are only promoted when liquidity remains acceptable.

## Changes

- Mean-reversion metrics now expose `historicalPercentile` against prior observed prices.
- Mean-reversion metrics now expose `distanceFromMovingAverage` alongside the existing z-score.
- Low-price setups now emit `lowPriceSignal` and must pass `liquidityAcceptable` before receiving `Accumulate Candidate`.
- Mean-reversion metrics now expose `liquidityProxy`, `latestQuantity`, `averageQuantity`, and `relativeLiquidity`.
- Mean-reversion reasons now explain percentile, moving-average distance, and whether the liquidity gate accepted or rejected the setup.
- Quant drilldown groups now include a Mean reversion panel with z-score, percentile, distance, low-price, and liquidity fields.
- Asset research drilldowns now surface the mean-reversion percentile and liquidity gate in per-asset views.

## Verification

- `npm.cmd test -- tests/unit/quantSignals.test.ts`: 1 file passed, 33 tests passed.
- `npm.cmd test -- tests/unit/marketBrowser.test.ts`: 1 file passed, 13 tests passed.
- `npm.cmd run typecheck`: passed.
- CLI JSON scan check: `quant scan --top 100 --format json` emitted `historicalPercentile`, `distanceFromMovingAverage`, `lowPriceSignal`, and `liquidityAcceptable`.
- `npm.cmd run lint`: passed.
- `git diff --check`: passed.
- diff secret scan for connection strings, Vercel/GitHub/OpenAI-style tokens, and private key headers: no matches.
- `git ls-files .env.local .env .vercel node_modules .next`: no tracked files.
- `npm.cmd test`: 33 files passed, 406 tests passed.
- `npm.cmd run build`: passed with Next.js production build.

## Known External Blockers

- GitHub secret `VERCEL_TOKEN` is still missing for the Deploy to Vercel workflow.
- The connected Vercel project/account still reports deployment-disabled behavior in scheduler evidence (`DEPLOYMENT_DISABLED` / HTTP 402).
- Production refresh readiness still depends on configured runtime secrets/env such as `DATABASE_URL` and a cron refresh secret.

These blockers are outside this mean-reversion checkpoint and must be fixed in GitHub/Vercel configuration before production deployment and scheduler checks can turn green.
