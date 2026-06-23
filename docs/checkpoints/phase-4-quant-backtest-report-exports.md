# Phase 4 Quant Backtest Report Exports Checkpoint

- date: 2026-06-23
- code commit: 4956856139e845267497f1f895f2d07415c02983
- objective: make long-term quant backtest reports expose the median return, liquidity impact, false-positive proxy, and category drilldown evidence required by the goal document.

## Changes

- Quant backtest Markdown group tables now include median return for family, label, and category sections.
- Quant backtest Markdown category rows now include liquidity impact, matching the family and label drilldowns.
- Quant backtest CSV now exports a structured handoff with `summary`, `group`, and `trade` rows.
- CSV summary rows include win rate, average return, median return, max drawdown, turnover, liquidity impact proxy, and false-positive proxy.
- CSV group rows include by-family, by-label, and by-category counts plus win rate, average return, median return, liquidity impact, and false-positive proxy.
- Existing trade fields remain present in CSV, including `signal_id`, `asset_key`, `direction`, prices, `direction_adjusted_return`, score, confidence, and outcome.

## Verification

- `npm.cmd test -- tests/unit/quantSignals.test.ts`: 1 file passed, 30 tests passed.
- `npm.cmd run typecheck`: passed.
- CLI Markdown export check: `quant backtest --top 8 --max-windows 3 --format markdown` showed median return, liquidity impact, false-positive proxy, and the expanded family/label/category tables.
- CLI CSV export check: `quant backtest --top 8 --max-windows 3 --format csv` showed `row_type`, `median_return`, `max_drawdown`, `turnover`, summary rows, by-family rows, and by-category rows.
- `npm.cmd run lint`: passed.
- `git diff --check`: passed.
- diff secret scan for connection strings, Vercel/GitHub/OpenAI-style tokens, and private key headers: no matches.
- `git ls-files .env.local .env .vercel node_modules .next`: no tracked files.
- `npm.cmd test`: 33 files passed, 403 tests passed.
- `npm.cmd run build`: passed with Next.js production build.

## Known External Blockers

- GitHub secret `VERCEL_TOKEN` is still missing for the Deploy to Vercel workflow.
- The connected Vercel project/account still reports deployment-disabled behavior in scheduler evidence (`DEPLOYMENT_DISABLED` / HTTP 402).
- Production refresh readiness still depends on configured runtime secrets/env such as `DATABASE_URL` and a cron refresh secret.

These blockers are outside this report-export checkpoint and must be fixed in GitHub/Vercel configuration before production deployment and scheduler checks can turn green.
