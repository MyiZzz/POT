# Checkpoint: phase-4-backtest-preset-replay-exports

## Phase

Phase 4: Long-term quant signal engine.

## Objective

Expose current quant replay exports directly from `/backtest` so preset-filtered replay analysis can be downloaded as CSV or Markdown without manually rebuilding the API URL.

## Completed Work

- Added `quantBacktestExportHref` in `src/app/backtest/page.tsx`.
- Added replay export actions to the Quant signal replay panel:
  - `Replay CSV`,
  - `Replay MD`.
- Export links preserve:
  - active `preset`,
  - explicit `family` and `label` filters when no preset is active,
  - `category`,
  - `top`,
  - `horizonHours`,
  - `maxWindows`,
  - locale.
- Extended the backtest page regression test to assert the preset replay CSV and Markdown URLs.

## Changed Files

- `docs/checkpoints/phase-4-backtest-preset-replay-exports.md`
- `src/app/backtest/page.tsx`
- `tests/unit/backtestPage.test.ts`

## Database Migrations

None.

This is a read-only UI export-link improvement. It does not write Postgres rows or alter schemas.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/backtestPage.test.ts
npm.cmd run typecheck
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- deploy smoke --url http://127.0.0.1:49228 --concurrency 1 --retry-count 1 --retry-delay-ms 250
```

## Verification Result

- Focused backtest page test passed: 1 file, 3 tests.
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
  - local cache freshness passed with cache age `18` minutes.
  - bounded Phase 1 unit suite passed: 11 files, 168 tests.

## UI / Browser Verification

- Local production server was started on port `49228` with temporary local refresh secrets.
- Readiness polling used `/api/sources`.
- Local production `deploy smoke` returned:
  - smoke ok: `yes`.
  - phase 1 ready: `no`.
  - cache status: `fresh`.
  - cache age: `18` minutes.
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
  - `/backtest?preset=season-demand&top=12&horizonHours=2&maxWindows=3` contains a preset replay CSV link,
  - `/backtest?preset=season-demand&top=12&horizonHours=2&maxWindows=3` contains a preset replay Markdown link,
  - `/api/quant/backtest?preset=season-demand&top=12&horizonHours=2&maxWindows=3&format=csv` returns `text/csv`,
  - the CSV export contains `season_phase`,
  - `/api/quant/backtest?preset=season-demand&top=12&horizonHours=2&maxWindows=3&format=markdown` returns `text/markdown`,
  - the Markdown export contains `# Quant Signal Backtest`.
- The temporary local production server was stopped after verification.

## Data Verification

- No live Postgres rows were written.
- Phase verification and deploy smoke were read-only.
- The local cache was fresh; no tracked data files were changed.

## Strategy Test Result

- No short-term strategy generation, route math, ROI formula, playbook logic, scanner ranking, or trade simulation formula changed.
- Quant backtest formula behavior remains unchanged; this checkpoint only exposes existing filtered replay exports in the UI.

## Production Deployment Verification

- Production deployment was intentionally skipped for this local-first checkpoint per the active user instruction: do not work on Vercel now; continue locally and update Vercel integration later.

## Known Risks

- The export links rely on the existing `/api/quant/backtest` bounded replay implementation; they do not add a persisted warehouse export yet.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Production remains behind local work until Vercel is resumed.

## Next Checkpoint

Continue local Phase 4 by adding category-aware preset slices or persisted replay run selection once warehouse credentials are available. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`daacf40ddac9ea457494abfc7194f67c92855198`

## Git Tag

`phase-4-backtest-preset-replay-exports-local`
