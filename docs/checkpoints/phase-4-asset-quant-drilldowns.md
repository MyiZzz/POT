# Checkpoint: phase-4-asset-quant-drilldowns

## Phase

Phase 4: Long-term quant signal engine.

## Objective

Expose the volatility, season-phase, and cross-source persistence drilldowns on each asset detail page so per-asset research does not depend on the global `/quant` table alone.

## Completed Work

- Reused `quantSignalDrilldownGroups` on `/market/[assetId]`.
- Added per-asset drilldown panels for:
  - `volatility_breakout`,
  - `season_phase`,
  - `cross_source_disagreement`.
- Each asset-level drilldown shows:
  - signal label,
  - score,
  - confidence,
  - family-specific metric highlights,
  - full signal reasons.
- Kept existing quant signal table intact for all seven families.
- Added a regression test that builds drilldowns from real asset research signals.
- Reused existing `panel`, `twoColumn`, `compactTable`, and `panelSubtle` styles; no new styling primitives were required.

## Changed Files

- `docs/checkpoints/phase-4-asset-quant-drilldowns.md`
- `src/app/market/[assetId]/page.tsx`
- `tests/unit/marketBrowser.test.ts`

## Database Migrations

None.

This is a read-only UI improvement. It does not write Postgres rows or alter schemas.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/marketBrowser.test.ts
npm.cmd run typecheck
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- data refresh
npm.cmd run cli -- deploy smoke --url http://127.0.0.1:49195 --concurrency 1 --retry-count 1 --retry-delay-ms 250
```

## Verification Result

- Focused market browser tests passed: 1 file, 12 tests.
- Typecheck passed.
- Full unit suite passed: 29 files, 260 tests.
- Lint passed with zero warnings.
- Production build passed.
- `phase verify --include-unit-tests` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials.
  - passed checks: `15`.
  - warnings: `0`.
  - blocked checks: `3`.
  - dry-run evidence included `1134` assets, `1134` market snapshots, `3320` exchange pairs, and `29` raw samples.
  - bounded Phase 1 unit suite passed: 11 files, 168 tests.
- Local cache freshness was close to the 60-minute target during phase verification:
  - cache status: `fresh`.
  - cache age: `54` minutes.
- Local cache was refreshed before runtime smoke:
  - saved `1134` market snapshots,
  - saved `3320` exchange edges,
  - saved `29` raw samples.

## UI / Browser Verification

- Local production server was started on port `49195` with temporary local refresh secrets.
- Readiness polling used `/api/sources`.
- Local production `deploy smoke` returned:
  - smoke ok: `yes`.
  - phase 1 ready: `no`.
  - cache status: `fresh`.
  - cache age: `1` minute.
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
- Additional dynamic asset page HTML check passed for `/market/poe2scout%3Aunique-14035`:
  - `Volatility compression`,
  - `Season phase`,
  - `Cross-source persistence`.
- The temporary local production server was stopped after verification.

## Data Verification

- No live Postgres rows were written.
- `data refresh` updated local ignored cache state only.
- Tracked changes remained limited to the asset detail page, the focused test, and this checkpoint.

## Strategy Test Result

- No short-term strategy generation, route math, ROI formula, playbook logic, scanner ranking, or backtest trade simulation changed.
- Quant backtest behavior remains compatible with the existing signal labels and metrics.

## Production Deployment Verification

- Implementation commit `7391747469c4180660938c6e2cc03b9eaef24ed8` was pushed to `origin/main`.
- Git tag `phase-4-asset-quant-drilldowns-prod` was pushed.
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

- Per-asset drilldowns are server-rendered metric summaries, not interactive expandable rows yet.
- The asset page still shows the full seven-family quant table separately from the drilldown panels.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Vercel production deployment may remain blocked by the connected team's fair-use state.

## Next Checkpoint

Continue Phase 4 by adding filter presets for the persistence-oriented signal families, or move into quant backtest drilldowns by signal family and label.
