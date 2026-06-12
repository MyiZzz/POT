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

Pending production deploy attempt.

## Known Risks

- The new JSON metadata is additive and should not break existing clients that read the original quant backtest report fields.
- Production Vercel deployment is still expected to remain externally blocked until the current team/account fair-use issue is resolved.

## Next Checkpoint

Continue tightening Phase 4 quant/backtest research UI behavior or resolve the external Vercel/Postgres environment blockers.

## Commit Hash

Pending.

## Git Tag

Pending.
