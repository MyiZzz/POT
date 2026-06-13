# Checkpoint: phase-4-backtest-preset-category-slices

## Phase

Phase 4: Long-term quant signal engine.

## Objective

Expose category-aware replay slices for persistence-oriented quant presets so `/backtest` can show which market categories are driving each preset bucket.

## Completed Work

- Added `QuantBacktestPresetCategoryDrilldown` in `src/lib/quant/view.ts`.
- Added `quantBacktestPresetCategoryDrilldowns`.
- Reused the existing quant backtest drilldown stats path for family-label and preset-category rows.
- Updated `/backtest` to build bounded preset reports once and derive:
  - preset summary rows,
  - preset/category drilldown rows.
- Added a `Preset / category drilldown` table to `/backtest` with:
  - preset title,
  - category,
  - sample count,
  - win rate,
  - median return,
  - false-positive proxy,
  - liquidity impact proxy,
  - a direct preset + category replay filter link.
- Added regression tests for the helper and rendered page behavior.

## Changed Files

- `docs/checkpoints/phase-4-backtest-preset-category-slices.md`
- `src/app/backtest/page.tsx`
- `src/lib/quant/view.ts`
- `tests/unit/backtestPage.test.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

None.

This is a read-only replay UI and view-helper improvement. It does not write Postgres rows or alter schemas.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/backtestPage.test.ts tests/unit/quantSignals.test.ts
npm.cmd run typecheck
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- deploy smoke --url http://127.0.0.1:49238 --concurrency 1 --retry-count 1 --retry-delay-ms 250
```

## Verification Result

- Focused backtest and quant signal tests passed: 2 files, 33 tests.
- Typecheck passed.
- Full unit suite passed: 29 files, 265 tests.
- Lint passed with zero warnings.
- Production build passed.
- `phase verify --include-unit-tests` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials.
  - passed checks: `15`.
  - warnings: `0`.
  - blocked checks: `3`.
  - dry-run evidence included `1134` assets, `1134` market snapshots, `3606` exchange pairs, and `29` raw samples.
  - market-scope evidence included `3320` exchange pairs, `7568` item history rows, and `7568` daily market stats rows.
  - local cache freshness passed with cache age `26` minutes.
  - bounded Phase 1 unit suite passed: 11 files, 168 tests.

## UI / Browser Verification

- Local production server was started on port `49238` with temporary local refresh secrets.
- Readiness polling used `/api/sources`.
- Local production `deploy smoke` returned:
  - smoke ok: `yes`.
  - phase 1 ready: `no`.
  - cache status: `fresh`.
  - cache age: `26` minutes.
  - market snapshots: `1134`.
  - exchange pairs: `3606`.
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
- Additional local production assertions passed for:
  - `/backtest?preset=season-demand&top=20&horizonHours=1&maxWindows=4` contains `Preset / category drilldown`,
  - the same page contains `Category-aware replay slices`,
  - the same page contains at least one preset/category filter link,
  - the same page still contains preset replay CSV and Markdown export links.
- The temporary local production server was stopped after verification.

## Data Verification

- No live Postgres rows were written.
- Phase verification and deploy smoke were read-only.
- The local cache was fresh; no tracked data files were changed.

## Strategy Test Result

- No short-term strategy generation, route math, ROI formula, playbook logic, scanner ranking, or trade simulation formula changed.
- Quant backtest formula behavior remains unchanged; this checkpoint only groups existing preset replay trades by category.

## Production Deployment Verification

- Production deployment was intentionally skipped for this local-first checkpoint per the active user instruction: do not work on Vercel now; continue locally and update Vercel integration later.

## Known Risks

- Preset/category rows are bounded by the current replay window and `top` setting; sparse windows can still show the empty-state row.
- Presets remain static shortcuts over current signal family and label semantics; they do not yet encode additional persistence thresholds.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Production remains behind local work until Vercel is resumed.

## Next Checkpoint

Continue local Phase 4 by adding category-aware preset export links or persisted replay run selection once warehouse credentials are available. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`5f3c57864ce002288fda23ccc3a9feae83caadb9`

## Git Tag

`phase-4-backtest-preset-category-slices-local`
