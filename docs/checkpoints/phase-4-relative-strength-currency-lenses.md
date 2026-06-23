# Phase 4 Relative Strength Currency Lenses Checkpoint

- date: 2026-06-23
- code commit: a09b54ecf707d657ad3b926bf01c3be7257c54e6
- objective: make relative-strength signals compare asset momentum against Divine, Chaos, and Exalted base currencies so nominal Exalted gains can be separated from purchasing-power gains.

## Changes

- Relative strength signals now derive a shared base-currency benchmark set from the full asset universe, not only the currently filtered report slice.
- Relative strength metrics now expose `relativeStrengthVsDivine`, `relativeStrengthVsChaos`, and `relativeStrengthVsExalted`.
- Relative strength metrics now expose benchmark momentum values, `nominalExaltedMomentum`, `purchasingPowerRelativeStrength`, and `availableBaseCurrencyBenchmarks`.
- Relative strength scoring and labels now use the best available purchasing-power lens, preferring Divine, then Chaos, then Exalted.
- Quant drilldown groups now include a Relative strength panel with visible Divine, Chaos, Exalted, benchmark, and purchasing-power metrics.
- Asset research drilldowns now surface relative-strength lenses alongside volatility, season, and cross-source evidence.

## Verification

- `npm.cmd test -- tests/unit/quantSignals.test.ts`: 1 file passed, 32 tests passed.
- `npm.cmd test -- tests/unit/marketBrowser.test.ts`: 1 file passed, 13 tests passed.
- `npm.cmd run typecheck`: passed.
- CLI JSON scan check: `quant scan --top 80 --format json` emitted `relativeStrengthVsDivine`, `relativeStrengthVsChaos`, `relativeStrengthVsExalted`, and `purchasingPowerRelativeStrength`.
- `npm.cmd run lint`: passed.
- `git diff --check`: passed.
- diff secret scan for connection strings, Vercel/GitHub/OpenAI-style tokens, and private key headers: no matches.
- `git ls-files .env.local .env .vercel node_modules .next`: no tracked files.
- `npm.cmd test`: 33 files passed, 405 tests passed.
- `npm.cmd run build`: passed with Next.js production build.

## Known External Blockers

- GitHub secret `VERCEL_TOKEN` is still missing for the Deploy to Vercel workflow.
- The connected Vercel project/account still reports deployment-disabled behavior in scheduler evidence (`DEPLOYMENT_DISABLED` / HTTP 402).
- Production refresh readiness still depends on configured runtime secrets/env such as `DATABASE_URL` and a cron refresh secret.

These blockers are outside this relative-strength checkpoint and must be fixed in GitHub/Vercel configuration before production deployment and scheduler checks can turn green.
