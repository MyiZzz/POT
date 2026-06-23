# Phase 4 Windowed Trend Momentum Checkpoint

- date: 2026-06-23
- code commit: 0895329f0bae7c4778294caf728bfa1a5e462f04
- objective: make trend/momentum signals expose explicit N-hour and N-day trend windows in addition to full-history momentum.

## Changes

- Trend momentum signals now sort price history before trend calculations.
- Trend metrics now expose a 24h window through `nHourTrendWindowHours`, `nHourMomentum`, and `nHourObservedHours`.
- Trend metrics now expose a 7d window through `nDayTrendWindowDays`, `nDayMomentum`, and `nDayObservedHours`.
- Windowed trend calculations fall back to the earliest available point when history is shorter than the target window and record the actual observed hours.
- Trend scoring now incorporates 24h and 7d momentum alongside full-history momentum, MA spread, MA slope, breakout, and close-run metrics.
- Trend reasons now explain the 24h and 7d trend windows.
- Quant drilldown groups now include a Trend / momentum panel with 24h, 7d, MA slope, breakout, and higher-run fields.
- Asset research drilldowns now surface trend-window diagnostics alongside the other quant families.

## Verification

- `npm.cmd test -- tests/unit/quantSignals.test.ts`: 1 file passed, 35 tests passed.
- `npm.cmd test -- tests/unit/marketBrowser.test.ts`: 1 file passed, 13 tests passed.
- `npm.cmd run typecheck`: passed.
- CLI JSON scan check: `quant scan --top 120 --format json` emitted `nHourMomentum`, `nDayMomentum`, `nHourObservedHours`, and `nDayObservedHours`.
- `npm.cmd run lint`: passed.
- `git diff --check`: passed.
- diff secret scan for connection strings, Vercel/GitHub/OpenAI-style tokens, and private key headers: no matches.
- `git ls-files .env.local .env .vercel node_modules .next`: no tracked files.
- `npm.cmd test`: 33 files passed, 408 tests passed.
- `npm.cmd run build`: passed with Next.js production build.

## Known External Blockers

- GitHub secret `VERCEL_TOKEN` is still missing for the Deploy to Vercel workflow.
- The connected Vercel project/account still reports deployment-disabled behavior in scheduler evidence (`DEPLOYMENT_DISABLED` / HTTP 402).
- Production refresh readiness still depends on configured runtime secrets/env such as `DATABASE_URL` and a cron refresh secret.

These blockers are outside this windowed-trend checkpoint and must be fixed in GitHub/Vercel configuration before production deployment and scheduler checks can turn green.
