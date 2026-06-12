# Checkpoint: phase-4-quant-backtest-api-metadata

## Phase

Phase 4: long-term quant backtest API self-description.

## Objective

Make `/api/quant/backtest` JSON responses self-describing for research-console clients by exposing success, active filters, and count metadata alongside the existing quant backtest report.

## Completed Work

- Added `ok: true` to the default `/api/quant/backtest` JSON response.
- Added normalized `filters` metadata for `category`, `family`, `label`, `top`, `horizonHours`, and `maxWindows`.
- Added `counts` metadata for trades, evaluated windows, equity points, filtered categories, available families, and available labels.
- Preserved the existing `generatedAt`, `from`, `to`, `league`, `realm`, aggregate metrics, grouped stats, `equityCurve`, `trades`, and `notes` JSON fields.
- Kept Markdown and CSV export behavior unchanged.

## Changed Files

- `docs/checkpoints/phase-4-quant-backtest-api-metadata.md`
- `src/app/api/quant/backtest/route.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

None.

This checkpoint only changes the quant backtest API JSON envelope and unit tests.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/quantSignals.test.ts
npm.cmd --silent test
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
npm.cmd run start -- --hostname 0.0.0.0 --port 4173
Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:4173/api/quant/backtest?label=accumulate_candidate&top=10&maxWindows=2" -TimeoutSec 30
npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes
npm.cmd exec --package vercel@54.9.1 -- vercel inspect https://pot-puce-seven.vercel.app
```

## Verification Result

- Targeted quant signal tests passed: 1 file, 21 tests.
- Full unit suite passed: 22 files, 225 tests.
- Typecheck passed.
- Lint passed.
- Production build passed and generated `/api/quant/backtest`.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing environment configuration.
  - local cache freshness is still warning because the ignored local cache is stale.
  - bounded Phase 1 unit suite passed: 11 files, 156 tests.

## Data Verification

- No cache files or Postgres rows were written.
- The quant backtest API still reads from the existing market state data path.

## Strategy Test Result

No short-term strategy generation, ranking, persistence, or execution-playbook logic changed in this checkpoint.

## UI / Browser Verification

- Restarted local production preview on `http://localhost:4173/`.
- `GET /api/quant/backtest?label=accumulate_candidate&top=10&maxWindows=2` returned HTTP 200.
- The response included:
  - `ok: true`,
  - `filters.label: Accumulate Candidate`,
  - `filters.top: 10`,
  - `filters.horizonHours: 1`,
  - `filters.maxWindows: 2`,
  - `counts.trades: 10`,
  - `counts.windows: 1`,
  - `counts.equityPoints: 2`,
  - `counts.families: 7`,
  - `counts.labels: 4`.
- The returned trade count matched `counts.trades`.
- The first returned trade label was `Accumulate Candidate`.

## Production Deployment Verification

- Implementation commit `e402df4b8ec7a7d5a9b136e7db7cbb2429fbc1f4` was pushed to `origin/main`.
- Git tag `phase-4-quant-backtest-api-metadata-prod` was pushed.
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

- The new JSON metadata is additive and should not break existing clients that read the original quant backtest report fields.
- Production Vercel deployment is still expected to remain externally blocked until the current team/account fair-use issue is resolved.

## Next Checkpoint

Continue tightening Phase 4 quant/backtest research UI behavior or resolve the external Vercel/Postgres environment blockers.

## Commit Hash

`e402df4b8ec7a7d5a9b136e7db7cbb2429fbc1f4`

## Git Tag

`phase-4-quant-backtest-api-metadata-prod`
