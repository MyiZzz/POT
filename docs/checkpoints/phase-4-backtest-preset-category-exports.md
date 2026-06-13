# Checkpoint: phase-4-backtest-preset-category-exports

## Phase

Phase 4: Long-term quant signal engine.

## Objective

Add category-aware CSV and Markdown replay export links to the `/backtest` preset/category drilldown table so each row can be handed off as a bounded replay artifact.

## Completed Work

- Added a row-level preset/category filter helper in `src/app/backtest/page.tsx`.
- Extended the `/backtest` `Preset / category drilldown` table with `CSV` and `MD` actions.
- Wired those actions to `/api/quant/backtest` with:
  - preset id,
  - category,
  - current `top`,
  - current replay horizon,
  - current max window count,
  - requested export format.
- Kept the existing row `filter` link unchanged for interactive page filtering.
- Added regression coverage to prove rendered preset/category export links include category-aware CSV and Markdown URLs.

## Changed Files

- `docs/checkpoints/phase-4-backtest-preset-category-exports.md`
- `src/app/backtest/page.tsx`
- `tests/unit/backtestPage.test.ts`

## Database Migrations

None.

This is a read-only replay UI/export-link improvement. It does not write Postgres rows or alter schemas.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/backtestPage.test.ts
npm.cmd run typecheck
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- deploy smoke --url http://127.0.0.1:49248 --concurrency 1 --retry-count 1 --retry-delay-ms 250
```

## Verification Result

- Focused backtest page test passed: 1 file, 3 tests.
- Typecheck passed.
- Full unit suite passed: 29 files, 265 tests.
- Lint passed with zero warnings.
- Production build passed.
- `phase verify --include-unit-tests` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials.
  - passed checks: `15`.
  - warnings: `0`.
  - blocked checks: `3`.
  - dry-run evidence included `1134` assets, `1134` market snapshots, `3616` exchange pairs, and `29` raw samples.
  - market-scope evidence included `3606` exchange pairs, `7568` item history rows, and `7568` daily market stats rows.
  - local cache freshness passed with cache age `32` minutes.
  - bounded Phase 1 unit suite passed: 11 files, 168 tests.

## UI / Browser Verification

- Local production server was started on port `49248` with temporary local refresh secrets.
- Local production `deploy smoke` returned:
  - smoke ok: `yes`.
  - phase 1 ready: `no`.
  - cache status: `fresh`.
  - cache age: `34` minutes.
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
- Additional local production assertions passed for `/backtest?preset=season-demand&top=20&horizonHours=1&maxWindows=4`:
  - page contains `Preset / category drilldown`,
  - page contains `Category-aware replay slices`,
  - page contains at least one `category` query parameter,
  - page contains category-aware CSV replay export links,
  - page contains category-aware Markdown replay export links.
- The temporary local production server was stopped after verification. A follow-up port check confirmed no listener remained on `49248`.

## Data Verification

- No live Postgres rows were written.
- Phase verification and deploy smoke were read-only.
- The local cache was fresh; no tracked data files were changed.

## Strategy Test Result

- No short-term strategy generation, route math, ROI formula, playbook logic, scanner ranking, or trade simulation formula changed.
- Quant backtest formula behavior remains unchanged; this checkpoint only exposes export links for existing preset/category replay slices.

## Production Deployment Verification

- Production deployment was intentionally skipped for this local-first checkpoint per the active user instruction: do not work on Vercel now; continue locally and update Vercel integration later.

## Known Risks

- Preset/category exports are bounded by the current replay window and `top` setting; sparse windows can still produce few or no rows.
- Presets remain static shortcuts over current signal family and label semantics; they do not yet encode additional persistence thresholds.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Production remains behind local work until Vercel is resumed.

## Next Checkpoint

Continue local Phase 4 with persisted replay run selection or warehouse-backed replay evidence once credentials are available. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`3ac1673297c5e77bc7510685614a2759c42ddad1`

## Git Tag

`phase-4-backtest-preset-category-exports-local`
