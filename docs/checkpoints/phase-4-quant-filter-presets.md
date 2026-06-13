# Checkpoint: phase-4-quant-filter-presets

## Phase

Phase 4: Long-term quant signal engine.

## Objective

Add persistence-oriented quant filter presets so the research console can jump directly into the long-term signal buckets that need repeated review: cross-source persistence, volatility compression, and season demand.

## Completed Work

- Added `QUANT_SIGNAL_FILTER_PRESETS` in `src/lib/quant/view.ts`.
- Added preset URL parsing through `preset=` while preserving explicit `family=` and `label=` override behavior.
- Added preset-aware filter summaries.
- Added a preset strip to `/quant` using the existing compact filter control pattern.
- Preset counts are calculated from the same source signal report as the label, family, and category strips.
- `/quant?preset=cross-source-persistence` now passes `cross_source_disagreement` and `Watch` into the bounded page replay and generated backtest links.
- Added parser and page-render regression tests.

## Changed Files

- `docs/checkpoints/phase-4-quant-filter-presets.md`
- `src/app/quant/page.tsx`
- `src/lib/quant/view.ts`
- `tests/unit/quantPage.test.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

None.

This is a read-only quant UI and URL parsing improvement. It does not write Postgres rows or alter schemas.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/quantSignals.test.ts tests/unit/quantPage.test.ts
npm.cmd run typecheck
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- data refresh
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- deploy smoke --url http://127.0.0.1:49208 --concurrency 1 --retry-count 1 --retry-delay-ms 250
```

## Verification Result

- Focused quant tests passed: 2 files, 30 tests.
- Typecheck passed.
- Full unit suite passed: 29 files, 262 tests.
- Lint passed with zero warnings.
- Production build passed.
- Initial phase verification reported stale local cache:
  - passed checks: 14.
  - warnings: 1.
  - blocked checks: 3.
- Local market refresh then saved:
  - `1134` market snapshots,
  - `3606` exchange edges,
  - `29` raw samples.
- Final `phase verify --include-unit-tests` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials.
  - passed checks: `15`.
  - warnings: `0`.
  - blocked checks: `3`.
  - dry-run evidence included `1134` assets, `1134` market snapshots, `3606` exchange pairs, and `29` raw samples.
  - market-scope evidence included `3320` exchange pairs, `7568` item history rows, and `7568` daily market stats rows.
  - local cache freshness passed with cache age `1` minute.
  - bounded Phase 1 unit suite passed: 11 files, 168 tests.

## UI / Browser Verification

- Local production server was started on port `49208` with temporary local refresh secrets.
- Readiness polling used `/api/sources`.
- Local production `deploy smoke` returned:
  - smoke ok: `yes`.
  - phase 1 ready: `no`.
  - cache status: `fresh`.
  - cache age: `2` minutes.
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
- Additional `/quant?preset=cross-source-persistence` HTML content checks passed for:
  - `Cross-source persistence`,
  - `/quant?preset=cross-source-persistence`,
  - `family=cross_source_disagreement` and `label=watch`.
- The temporary local production server was stopped after verification.

## Data Verification

- Local cache refresh updated ignored local data only; tracked files were unchanged by refresh.
- No live Postgres rows were written.
- Phase verification and deploy smoke were read-only.

## Strategy Test Result

- No short-term strategy generation, route math, ROI formula, playbook logic, scanner ranking, or trade simulation formula changed.
- Quant backtest formula behavior remains unchanged; this checkpoint only adds preset routing into existing quant signal filters and bounded replay inputs.

## Production Deployment Verification

- Production deployment was intentionally skipped for this local-first checkpoint per the latest user instruction: do not work on Vercel now; continue locally and update Vercel integration later.

## Known Risks

- Presets are static shortcuts over current signal family and label semantics; they do not yet encode multi-condition persistence thresholds beyond what the signal families already calculate.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Production remains behind local work until Vercel is resumed.

## Next Checkpoint

Continue local Phase 4 by adding the same preset handoff to `/backtest`, or add category-aware preset slices once more local history is available. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`2c9aad782e9755991cc93301156a37e729deb8c5`

## Git Tag

`phase-4-quant-filter-presets-local`
