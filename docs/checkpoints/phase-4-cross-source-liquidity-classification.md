# Phase 4 Cross-source Liquidity Classification Checkpoint

Date: 2026-06-23

## Objective

Close the Phase 4 cross-source disagreement requirement from `goal.md`:

- compare POE2Scout vs poe.ninja divergence,
- treat divergence as opportunity or risk depending on liquidity and persistence.

## Code Checkpoint

- Code commit: `7077c38d7ff2b87d0a6b83b5b71b3cad3d578f80`
- Planned tag: `phase-4-cross-source-liquidity-classification`

## Changes

- Added a shared asset liquidity profile helper for confidence, quantity, supply, and volume-backed liquidity gating.
- Extended cross-source disagreement signals with explicit classification:
  - `opportunity` for material, persistent, liquid divergence,
  - `risk` for material divergence without persistence or acceptable liquidity,
  - `single_source` when no comparison source is present,
  - `neutral` for low-disagreement multi-source observations.
- Added cross-source metrics for opportunity/risk flags, liquidity gate, liquidity proxy, latest quantity, average quantity, and relative liquidity.
- Updated quant drilldown highlights to expose cross-source class and liquidity state in the UI/API view model.
- Added tests for liquid persistent divergence and thin persistent divergence risk classification.

## Verification

All checks passed before this checkpoint:

- `npm.cmd test -- tests/unit/quantSignals.test.ts`
- `npm.cmd run typecheck`
- `npm.cmd --silent run cli -- quant scan --top 120 --format json`
- `npm.cmd run lint`
- `git diff --check`
- sensitive diff scan for database URLs, tokens, API keys, and private keys
- `git ls-files .env.local .env .vercel node_modules .next`
- `npm.cmd test`
- `npm.cmd run build`

## Deployment State

Read-only deployment audit:

- Command: `npm.cmd --silent run cli -- deploy env --repo MyiZzz/POT --include-scheduler --include-failure-log --format json`
- Result: `ok: false`
- Vercel project link: present, project `pot`, project id `prj_HxYDmM5WcjD71LGHYyh0EPhXuEzs`
- Vercel cron: configured for `/api/cron/refresh` at `0 * * * *`
- GitHub missing required secret: `VERCEL_TOKEN`
- GitHub missing recommended variable: `REQUIRE_POSTGRES_REFRESH`
- Latest Deploy to Vercel run: `27999806543`, failed because `VERCEL_TOKEN` is missing
- Latest Refresh Market Cache scheduler run: `28001811850`, failed with Vercel HTTP 402 `DEPLOYMENT_DISABLED`
- Production URL remains not configured for `deploy env`, so production `/api/ingestion` was not fetched.

## Next Action

Continue Phase 4 optimization while the Vercel external blockers remain:

1. Set GitHub repository secret `VERCEL_TOKEN`.
2. Restore the Vercel project/account live state so scheduler calls no longer return `DEPLOYMENT_DISABLED`.
3. Re-run deployment and scheduler audits after the blockers are fixed.
