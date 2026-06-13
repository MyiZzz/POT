# Checkpoint: phase-4-cross-source-persistence

## Phase

Phase 4: Long-term quant signal engine.

## Objective

Strengthen the `cross_source_disagreement` quant signal so it distinguishes one-off source price divergence from divergence that persists across available source histories.

## Completed Work

- Expanded the source price index from current prices only to source observations with:
  - source id,
  - latest price,
  - prior history price,
  - available history hours.
- Added cross-source persistence metrics:
  - `observedSourcePrices`,
  - `historySourceCount`,
  - `priorDisagreement`,
  - `disagreementChange`,
  - `persistentDisagreement`,
  - `divergenceTrend`,
  - `maxHistoryHours`.
- Preserved existing current disagreement metrics:
  - `minSourcePrice`,
  - `maxSourcePrice`,
  - `disagreement`.
- Updated cross-source scoring to reward persistent divergence and widening source disagreement without treating unverified divergence as actionable.
- Updated reasons to explain whether source divergence is persistent, widening, narrowing, stable, or unverified.
- Kept the public `QuantSignal` shape unchanged.
- Added a regression test for persistent cross-source divergence across two source histories.

## Changed Files

- `docs/checkpoints/phase-4-cross-source-persistence.md`
- `src/lib/quant/signals.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

None.

This is a read-only quant signal calculation improvement. It uses cached source histories already present in `MarketState` and does not write Postgres rows or alter schemas.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/quantSignals.test.ts
npm.cmd run typecheck
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- deploy smoke --url http://127.0.0.1:49193 --concurrency 1 --retry-count 1 --retry-delay-ms 250
```

## Verification Result

- Focused quant signal tests passed: 1 file, 26 tests.
- Typecheck passed.
- Full unit suite passed: 29 files, 258 tests.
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
  - cache age: `30` minutes during phase verification.

## UI / Browser Verification

- Local production server was started on port `49193` with temporary local refresh secrets.
- Readiness polling used `/api/sources`.
- Local production `deploy smoke` returned:
  - smoke ok: `yes`.
  - phase 1 ready: `no`.
  - cache status: `fresh`.
  - cache age: `31` minutes.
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
- Cross-source signals now distinguish:
  - current source disagreement,
  - prior source disagreement,
  - persistence across source histories,
  - widening vs narrowing divergence,
  - unverified one-off divergence.

## Strategy Test Result

- No short-term strategy generation, route math, ROI formula, playbook logic, scanner ranking, or backtest trade simulation changed.
- Quant backtest behavior remains compatible with the existing signal labels and metrics.

## Production Deployment Verification

- Implementation commit `ca8bf1c664f13b4b61613403ebfbf0b02fd5e05b` was pushed to `origin/main`.
- Git tag `phase-4-cross-source-persistence-prod` was pushed.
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

- Persistence is inferred from cached source history and does not yet require exact timestamp alignment between sources.
- Divergence thresholds are conservative heuristics and should be recalibrated once more historical league data is available.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Vercel production deployment may remain blocked by the connected team's fair-use state.

## Next Checkpoint

Continue Phase 4 by exposing volatility, season-phase, and cross-source persistence drilldowns in the quant UI.
