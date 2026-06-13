# Checkpoint: phase-4-volatility-compression-persistence

## Phase

Phase 4: Long-term quant signal engine.

## Objective

Strengthen the `volatility_breakout` quant signal so it detects durable compression windows, narrow-range breakouts, breakout direction, and high-volatility risk penalties.

## Completed Work

- Added valid price-history normalization for quant signal calculations.
- Added range-width measurement for available price windows.
- Added compression persistence metrics:
  - `compressionRun`,
  - `compressionPersistence`,
  - `compressionWindowHours`.
- Added range-compression metrics:
  - `priorRangeWidth`,
  - `fullRangeWidth`,
  - `rangeCompression`.
- Added `breakoutDirection` to distinguish upward and downward breakouts after compression.
- Added `highVolatilityRisk` so whipsaw assets without durable compression can be labeled `Avoid / Distribution Risk`.
- Updated volatility signal reasons to explain compression persistence and high-volatility penalties.
- Kept the public `QuantSignal` shape unchanged.
- Added regression tests for:
  - durable compression breakout metrics,
  - high-volatility non-compression penalty behavior.

## Changed Files

- `docs/checkpoints/phase-4-volatility-compression-persistence.md`
- `src/lib/quant/signals.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

None.

This is a read-only quant signal calculation improvement. It does not write Postgres rows or alter schemas.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/quantSignals.test.ts
npm.cmd run typecheck
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- deploy smoke --url http://127.0.0.1:49192 --concurrency 1 --retry-count 1 --retry-delay-ms 250
```

## Verification Result

- Focused quant signal tests passed: 1 file, 25 tests.
- Typecheck passed.
- Full unit suite passed: 29 files, 257 tests.
- Lint passed with zero warnings.
- Production build passed.
- `phase verify --include-unit-tests` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials.
  - passed checks: `15`.
  - warnings: `0`.
  - blocked checks: `3`.
  - dry-run evidence included `1134` assets, `1134` market snapshots, `3320` exchange pairs, and `29` raw samples.
  - bounded Phase 1 unit suite passed: 11 files, 168 tests.
- Local cache freshness passed:
  - cache status: `fresh`.
  - cache age: `16` minutes during phase verification.

## UI / Browser Verification

- Local production server was started on port `49192` with temporary local refresh secrets.
- Readiness polling used `/api/sources`.
- Local production `deploy smoke` returned:
  - smoke ok: `yes`.
  - phase 1 ready: `no`.
  - cache status: `fresh`.
  - cache age: `17` minutes.
  - market snapshots: `1134`.
  - exchange pairs: `3320`.
  - raw samples: `29`.
  - latest strategies: `5`.
  - backtest available: `yes`.
  - cron protected: `yes`.
  - database configured: `no`.
  - database connected: `no`.
  - remote sync status: `not_configured`.
  - local sync status: `not_configured`.
- Smoke endpoint coverage included:
  - app pages `/`, `/dashboard`, `/scanner`, `/market`, `/quant`, `/backtest`, `/sources`,
  - source, ingestion, market, strategy, quant, backtest, and benchmark APIs,
  - markdown and CSV export variants,
  - dynamic market asset page and APIs,
  - dynamic strategy detail page and markdown export,
  - refresh and cron 401 protection checks.
- The temporary local production server was stopped after verification.

## Data Verification

- No live Postgres rows were written.
- Phase verification and deploy smoke were read-only.
- Volatility signals now distinguish:
  - persistent low-volatility compression,
  - narrow-range breakouts,
  - upward vs downward breakout direction,
  - high-volatility whipsaw risk without compression.

## Strategy Test Result

- No short-term strategy generation, route math, ROI formula, playbook logic, scanner ranking, or backtest trade simulation changed.
- Quant backtest behavior remains compatible with the existing signal labels and metrics.

## Production Deployment Verification

- Implementation commit `74efc6e9900446ab676faf60d725b679c87c2dfc` was pushed to `origin/main`.
- Git tag `phase-4-volatility-compression-persistence-prod` was pushed.
- The first `git push origin main` attempt failed with a transient network reset, while the tag push succeeded.
- `git push origin main` was retried and succeeded:
  - `a37f194..74efc6e  main -> main`.
- Manual production deploy was attempted with:
  - `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
- Vercel rejected the deploy before creating a new production deployment:
  - `Error: Your Team exceeded our fair use limits and has been blocked.`
- Production listing still shows the newest Ready deployment at `20h` old:
  - `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
- Production alias inspection confirms `https://pot-puce-seven.vercel.app` still points to:
  - deployment id `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`,
  - deployment URL `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`,
  - created `Fri Jun 12 2026 22:58:02 GMT+0800`,
  - status `Ready`.

## Known Risks

- Compression-window hours rely on available cached history timestamps; official league-level confidence still improves with longer Postgres history.
- Thresholds are conservative heuristics and should be recalibrated once more historical league data is available.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Vercel production deployment may remain blocked by the connected team's fair-use state.

## Next Checkpoint

Continue Phase 4 by exposing volatility and season-phase drilldowns in the quant UI, or by adding persistence-aware cross-source disagreement signals.
