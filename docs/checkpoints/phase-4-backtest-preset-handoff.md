# Checkpoint: phase-4-backtest-preset-handoff

## Phase

Phase 4: Long-term quant signal engine.

## Objective

Carry the persistence-oriented quant presets through the quant backtest workspace so `/backtest` and `/api/quant/backtest` can replay the same research buckets as `/quant`.

## Completed Work

- Updated `/backtest` to parse quant filters through `parseQuantSignalFilters`.
- Added direct `preset=` support to `/backtest`.
- Added the quant preset strip to the replay panel with:
  - preset title,
  - evaluated trade count,
  - win rate,
  - false-positive proxy,
  - replay links preserving `top`, `horizonHours`, `maxWindows`, locale, and category.
- Updated the `/backtest` to `/quant` handoff link to preserve active preset or family/label/category filters.
- Updated `/api/quant/backtest` to parse presets through the shared quant filter parser.
- Added API JSON evidence for active `preset` when a preset is supplied.
- Added page and API regression tests for preset handoff behavior.

## Changed Files

- `docs/checkpoints/phase-4-backtest-preset-handoff.md`
- `src/app/api/quant/backtest/route.ts`
- `src/app/backtest/page.tsx`
- `tests/unit/backtestPage.test.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

None.

This is a read-only replay UI and API parsing improvement. It does not write Postgres rows or alter schemas.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/backtestPage.test.ts tests/unit/quantSignals.test.ts
npm.cmd run typecheck
npm.cmd --silent test -- tests/unit/backtestPage.test.ts tests/unit/quantSignals.test.ts
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- deploy smoke --url http://127.0.0.1:49218 --concurrency 1 --retry-count 1 --retry-delay-ms 250
```

## Verification Result

- Focused backtest and quant signal tests passed: 2 files, 32 tests.
- Typecheck passed.
- Full unit suite passed: 29 files, 264 tests.
- Lint passed with zero warnings.
- Production build passed.
- `phase verify --include-unit-tests` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials.
  - passed checks: `15`.
  - warnings: `0`.
  - blocked checks: `3`.
  - dry-run evidence included `1134` assets, `1134` market snapshots, `3606` exchange pairs, and `29` raw samples.
  - market-scope evidence included `3320` exchange pairs, `7568` item history rows, and `7568` daily market stats rows.
  - local cache freshness passed with cache age `12` minutes.
  - bounded Phase 1 unit suite passed: 11 files, 168 tests.

## UI / Browser Verification

- Local production server was started on port `49218` with temporary local refresh secrets.
- Readiness polling used `/api/sources`.
- Local production `deploy smoke` returned:
  - smoke ok: `yes`.
  - phase 1 ready: `no`.
  - cache status: `fresh`.
  - cache age: `12` minutes.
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
  - `/backtest?preset=season-demand&top=12&horizonHours=2&maxWindows=3` contains `Season demand`,
  - `/backtest?preset=season-demand&top=12&horizonHours=2&maxWindows=3` contains `/backtest?preset=season-demand`,
  - `/backtest?preset=season-demand&top=12&horizonHours=2&maxWindows=3` contains `/quant?preset=season-demand`,
  - `/api/quant/backtest?preset=cross-source-persistence&top=10&maxWindows=3` contains `"preset":"cross-source-persistence"`,
  - `/api/quant/backtest?preset=cross-source-persistence&top=10&maxWindows=3` contains `"family":"cross_source_disagreement"`.
- The temporary local production server was stopped after verification.

## Data Verification

- No live Postgres rows were written.
- Phase verification and deploy smoke were read-only.
- The local cache was already fresh from the previous local checkpoint; no tracked data files were changed.

## Strategy Test Result

- No short-term strategy generation, route math, ROI formula, playbook logic, scanner ranking, or trade simulation formula changed.
- Quant backtest formula behavior remains unchanged; this checkpoint only routes preset filters into existing replay calculations and exports.

## Production Deployment Verification

- Production deployment was intentionally skipped for this local-first checkpoint per the active user instruction: do not work on Vercel now; continue locally and update Vercel integration later.

## Known Risks

- Preset rows run additional bounded replay summaries on the `/backtest` page. The current preset set is small, so this remains acceptable locally.
- Presets remain static shortcuts over current signal family and label semantics; they do not yet encode additional persistence thresholds.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Production remains behind local work until Vercel is resumed.

## Next Checkpoint

Continue local Phase 4 by adding category-aware preset slices, or expose preset replay exports from `/backtest` panel actions. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`0cd9dfae130af358dbe90c3801485ee52c2763c9`

## Git Tag

`phase-4-backtest-preset-handoff-local`
