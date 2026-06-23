# Phase 4 Volume Expansion Noise Classification Checkpoint

- date: 2026-06-23
- code commit: 427583e0a3c2943e2d691099a614420782b13c38
- objective: make volume-expansion signals distinguish confirmed price-and-volume moves, stable-price volume spikes, volume collapse warnings, and low-volume noise.

## Changes

- Volume-expansion metrics now expose `latestPriceMove`, `priorAverageQuantity`, and `relativeVolume`.
- Volume-expansion metrics now expose `priceIncreaseWithVolumeExpansion`, `stablePriceVolumeSpike`, `volumeCollapseWarning`, and `lowVolumeNoise`.
- Volume-expansion labels now avoid promoting low-volume noise and mark volume collapse as `Avoid / Distribution Risk`.
- Volume-expansion reasons now explain price-and-volume confirmation, stable-price spikes, collapse warnings, and low-volume noise.
- Quant drilldown groups now include a Volume expansion panel with expansion, relative volume, price+volume, stable spike, and noise fields.
- Asset research drilldowns now surface volume-expansion diagnostics alongside relative strength, mean reversion, volatility, season, and cross-source evidence.

## Verification

- `npm.cmd test -- tests/unit/quantSignals.test.ts`: 1 file passed, 34 tests passed.
- `npm.cmd test -- tests/unit/marketBrowser.test.ts`: 1 file passed, 13 tests passed.
- `npm.cmd run typecheck`: passed.
- CLI JSON scan check: `quant scan --top 120 --format json` emitted `priceIncreaseWithVolumeExpansion`, `stablePriceVolumeSpike`, `volumeCollapseWarning`, and `lowVolumeNoise`.
- `npm.cmd run lint`: passed.
- `git diff --check`: passed.
- diff secret scan for connection strings, Vercel/GitHub/OpenAI-style tokens, and private key headers: no matches.
- `git ls-files .env.local .env .vercel node_modules .next`: no tracked files.
- `npm.cmd test`: 33 files passed, 407 tests passed.
- `npm.cmd run build`: passed with Next.js production build.

## Known External Blockers

- GitHub secret `VERCEL_TOKEN` is still missing for the Deploy to Vercel workflow.
- The connected Vercel project/account still reports deployment-disabled behavior in scheduler evidence (`DEPLOYMENT_DISABLED` / HTTP 402).
- Production refresh readiness still depends on configured runtime secrets/env such as `DATABASE_URL` and a cron refresh secret.

These blockers are outside this volume-expansion checkpoint and must be fixed in GitHub/Vercel configuration before production deployment and scheduler checks can turn green.
