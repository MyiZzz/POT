# Phase 4 Dashboard Quant Label Replay Checkpoint

Date: 2026-06-24

## Objective

Make the quant dashboard show both current signal buckets and historical replay behavior, using existing quant backtest data.

## Code Checkpoint

- Code commit: `bba12b12425a0f6f263711b555ce0152fc4c1abd`
- Planned tag: `phase-4-dashboard-quant-label-replay`

## Changes

- Added dashboard replay summaries by signal label bucket from existing `quantBacktest.byLabel` data.
- Added a first-screen dashboard table for Watch, Accumulate Candidate, Avoid / Distribution Risk, and Experimental replay performance.
- Kept the implementation scoped to existing dashboard and quant replay helpers; no new persistence or replay model was added.

## Verification

All checks passed before this checkpoint:

- `npm.cmd test -- tests/unit/dashboard.test.ts`
- `npm.cmd run typecheck`
- `git diff --check`
- `npm.cmd run lint`
- `npm.cmd test -- tests/unit/dashboardData.test.ts tests/unit/productionSmoke.test.ts`
- sensitive diff scan for database URLs, tokens, API keys, and private keys
- `git ls-files .env.local .env .vercel node_modules .next`
- `npm.cmd test`
- `npm.cmd run build`

## Deployment State

Read-only deployment audit before this checkpoint still reported external blockers:

- Vercel project link: present, project `pot`, project id `prj_HxYDmM5WcjD71LGHYyh0EPhXuEzs`
- Vercel cron: configured for `/api/cron/refresh` at `0 * * * *`
- GitHub missing required secret: `VERCEL_TOKEN`
- GitHub missing recommended variable: `REQUIRE_POSTGRES_REFRESH`
- Latest Deploy to Vercel run before this checkpoint: `28003569975`, failed because `VERCEL_TOKEN` is missing
- Latest Refresh Market Cache scheduler run before this checkpoint: `28046908691`, failed with Vercel HTTP 402 `DEPLOYMENT_DISABLED`
- Production URL remains not configured for `deploy env`, so production `/api/ingestion` was not fetched.

## Next Action

Continue code-side Phase 4 improvements while the deployment blockers remain:

1. Set GitHub repository secret `VERCEL_TOKEN`.
2. Restore the Vercel project/account live state so scheduler calls no longer return `DEPLOYMENT_DISABLED`.
3. Re-run deployment and scheduler audits after the blockers are fixed.
