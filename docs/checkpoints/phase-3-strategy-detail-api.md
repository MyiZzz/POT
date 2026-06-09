# Checkpoint: phase-3-strategy-detail-api

## Phase

Phase 2: Short-term arbitrage engine upgrade.

Phase 3: Market browser and historical charting.

## Objective

Expose strategy detail through the Web API, matching the `goal.md` requirement that major APIs include latest strategies and strategy detail.

## Completed Work

- Added `GET /api/strategies/[id]` for strategy detail lookups.
- Returned full strategy payloads with `generatedAt` and `nextValidationTarget` context when the strategy is present in the current scan.
- Returned structured 404 payloads for unavailable strategy ids, including matched static recipe context when the id maps to a known recipe.
- Extracted shared `strategyLookup` helpers so the strategy detail page and API use the same strategy/recipe id matching.
- Updated README API documentation.
- Added unit coverage for strategy detail lookup and recipe fallback ids.

## Changed Files

- `README.md`
- `src/app/api/strategies/[id]/route.ts`
- `src/app/strategies/[id]/page.tsx`
- `src/lib/strategies/strategyLookup.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

None.

This checkpoint reads the current cache and strategy scan results. It does not change warehouse schema or persistence behavior.

## Commands Run

```bash
npm test -- tests/unit/strategies.test.ts
npm run typecheck
npm run lint
npm test
npm run build
npm run cli -- scan --dry-run --top 12 --format json
npm run cli -- data audit --remote --format json
npm run cli -- sources validate --format json
git diff --check
```

Also ran a changed-file sensitive-word scan including untracked files. No credential values were found.

## Verification Result

- `npm test -- tests/unit/strategies.test.ts`: passed, 7 tests.
- `npm run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm run lint`: passed.
- `npm test`: passed, 8 files and 41 tests.
- `npm run build`: passed and generated all current app/API routes, including the new `/api/strategies/[id]` route.
- `scan --dry-run --top 12 --format json`: passed and returned detail-ready strategies with source refs, playbooks, risk reasons, ROI, liquidity, freshness, and wear metrics.
- `data audit --remote --format json`: passed and reported `remoteComparison.status = not_configured` because `DATABASE_URL` is absent.
- `sources validate --format json`: passed; POE2Scout and poe2db returned ok, poe.ninja remained degraded with HTTP 400 validation errors, reference-only sources remained degraded/disabled as expected.
- `git diff --check`: passed.

## Strategy Test Result

Existing strategy tests passed. The new test verifies:

- a current strategy id resolves to a strategy detail payload,
- a recipe-shaped id that is absent from the current scan resolves to recipe fallback context for unavailable detail states.

## UI / Browser Verification

`npm run build` passed for `/strategies/[id]`, `/api/strategies`, and `/api/strategies/[id]`. Production Vercel smoke verification should be run after deploying this checkpoint.

## Known Risks

- Cloud Postgres remains unverified because `DATABASE_URL` is not configured.
- The detail API currently reflects the current cache-backed scan. Once strategy runs are stored and read from Postgres, this route should support historical run ids.
- The 404 fallback intentionally exposes only recipe metadata, not raw source excerpts.

## Next Checkpoint

Once Cloud Postgres credentials are configured, verify strategy detail against persisted `strategy_runs`, `strategies`, `strategy_edges`, and `strategy_playbooks`. If credentials remain unavailable, continue improving cache-backed scanner and market research APIs.

## Commit Hash

Implementation commit: `24a94374553a4c1b8aee81f21fe1cdf85543a309`

## Git Tag

`phase-3-strategy-detail-api`
