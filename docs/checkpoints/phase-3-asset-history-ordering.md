# Checkpoint: phase-3-asset-history-ordering

## Phase

Phase 3: market browser and historical chart correctness.

## Objective

Make asset detail daily OHLC and volume history deterministic when source history points arrive out of order, so charts and tables reflect true chronological open, close, and volume sequencing.

## Completed Work

- Updated `dailyOhlcFromHistory` to preserve each history point timestamp before grouping.
- Sorted each day's points by timestamp before calculating open, high, low, close, and summed volume.
- Sorted asset `volumeHistory` by timestamp before exposing it to charts, CSV, Markdown, and API payloads.
- Updated the daily OHLC unit test to use unsorted input and prove open/close are chronological rather than input-order dependent.

## Changed Files

- `docs/checkpoints/phase-3-asset-history-ordering.md`
- `src/lib/market/assetResearch.ts`
- `tests/unit/marketBrowser.test.ts`

## Database Migrations

None.

This checkpoint only changes cache-backed asset history aggregation and does not alter schema or persistence.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/marketBrowser.test.ts
npm.cmd --silent test
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
npm.cmd run start -- --hostname 0.0.0.0 --port 4173
Invoke-WebRequest -UseBasicParsing -Uri http://localhost:4173/market/poe2scout%3Astorm-rune -TimeoutSec 30
Invoke-WebRequest -UseBasicParsing -Uri http://localhost:4173/api/market/poe2scout%3Astorm-rune/history -TimeoutSec 30
```

## Verification Result

- Targeted market browser tests passed: 1 file, 11 tests.
- Full unit suite passed: 22 files, 224 tests.
- Typecheck passed.
- Lint passed.
- Production build passed and generated the expected app/API route graph.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing environment configuration.
  - local cache freshness is still warning because the ignored local cache is stale.
  - bounded Phase 1 unit suite passed: 11 files, 156 tests.

## Data Verification

- No cache files or Postgres rows were written.
- The unit test now verifies daily OHLC bars are correct when hourly source points are unsorted.
- The local history API for `poe2scout:storm-rune` returned 7 daily OHLC bars and 7 volume points, both sorted chronologically.

## Strategy Test Result

No strategy generation, ranking, persistence, or execution-playbook logic changed in this checkpoint.

## UI / Browser Verification

- Production build passed.
- Restarted local production preview on `http://localhost:4173/`.
- `GET /market/poe2scout%3Astorm-rune` returned HTTP 200 and rendered `Daily OHLC` and `Volume` sections.
- `GET /api/market/poe2scout%3Astorm-rune/history` returned daily OHLC and volume arrays sorted by day/time.

## Production Deployment Verification

- Implementation commit `45713425050bc462890c9a491164a3fe16f2d7b7` was pushed to `origin/main`.
- Git tag `phase-3-asset-history-ordering-prod` was pushed.
- Manual production deploy command was attempted:
  - `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
- Vercel deployment is externally blocked:
  - `reason: deploy_failed`
  - `Error: Your Team exceeded our fair use limits and has been blocked.`
  - `Learn More: http://vercel.link/fair-use`
- Production alias inspection still points to the previous ready deployment:
  - alias: `https://pot-puce-seven.vercel.app`
  - deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - deployment url: `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
  - created: `Fri Jun 12 2026 22:58:02 GMT+0800`

## Known Risks

- Daily OHLC remains derived from cache-backed history until Postgres historical queries are fully wired into the asset detail route.
- Source `quantity` remains a volume proxy because public feeds do not expose uniform executed trade volume.
- Production Vercel deployment is still expected to remain externally blocked until the current team/account fair-use issue is resolved.

## Next Checkpoint

Continue tightening market browser history surfaces or resolve the external Vercel/Postgres environment blockers.

## Commit Hash

`45713425050bc462890c9a491164a3fe16f2d7b7`

## Git Tag

`phase-3-asset-history-ordering-prod`
