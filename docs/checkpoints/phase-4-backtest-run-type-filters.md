# Checkpoint: phase-4-backtest-run-type-filters

## Phase

Phase 4: Long-term quant signal engine.

## Objective

Add persisted backtest run-type filtering so local reports and API history can isolate regular backtest runs from quant backtest runs without requiring Vercel or warehouse credentials.

## Completed Work

- Added `BacktestRunTypeFilter` for `backtest` and `quant-backtest`.
- Extended persisted run summary reads with optional `runType`.
- Pushed the filter down to SQL using a bound prefix parameter:
  - existing run id filter remains `$2`,
  - run type prefix filter uses `$3`,
  - no user input is concatenated into SQL.
- Added `runType` metadata to `BacktestRunHistoryReport`.
- Added `- run type:` metadata to backtest run history Markdown.
- Extended `/api/backtest/history` with `runType=` / `type=` filtering.
- Extended `npm run cli -- report backtests` with `--run-type` / `--type`.
- Updated CLI usage text.
- Added regression tests for:
  - DB query params and SQL shape,
  - API JSON/Markdown skipped reports,
  - CLI Markdown/JSON skipped reports.

## Changed Files

- `docs/checkpoints/phase-4-backtest-run-type-filters.md`
- `src/app/api/backtest/history/route.ts`
- `src/cli/index.ts`
- `src/lib/db/researchStore.ts`
- `src/lib/reports/backtestHistory.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/backtestApi.test.ts`
- `tests/unit/cli.test.ts`
- `tests/unit/db.test.ts`

## Database Migrations

None.

This checkpoint only filters existing `backtest_runs` rows by run id prefix. It does not write Postgres rows or alter schemas.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/db.test.ts
npm.cmd --silent test -- tests/unit/backtestApi.test.ts
npm.cmd --silent test -- tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- deploy smoke --url http://127.0.0.1:49288 --concurrency 1 --retry-count 1 --retry-delay-ms 250
npm.cmd --silent run cli -- report backtests --run-type quant-backtest --limit 5 --format markdown
npm.cmd --silent run cli -- report backtests --type quant-backtest --limit 5 --format json
```

## Verification Result

- Focused DB test passed: 1 file, 43 tests.
- Focused API test passed: 1 file, 4 tests.
- Focused CLI test passed: 1 file, 17 tests.
- Typecheck passed.
- Full unit suite passed: 29 files, 273 tests.
- Lint passed with zero warnings.
- Production build passed.
- `phase verify --include-unit-tests` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials.
  - passed checks: `15`.
  - warnings: `0`.
  - blocked checks: `3`.
  - dry-run evidence included `1134` assets, `1134` market snapshots, `3616` exchange pairs, and `29` raw samples.
  - local cache freshness passed with cache age `10` minutes.
  - bounded Phase 1 unit suite passed: 11 files, 174 tests.

## UI / Browser Verification

- Local production server was started on port `49288` with temporary local refresh secrets.
- Local production `deploy smoke` returned:
  - smoke ok: `yes`.
  - phase 1 ready: `no`.
  - cache status: `fresh`.
  - cache age: `11` minutes.
  - market snapshots: `1134`.
  - exchange pairs: `3616`.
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
- Additional local assertions passed:
  - `/api/backtest/history?limit=5&runType=quant-backtest` returns JSON with `runType: quant-backtest`,
  - CLI Markdown history includes `- run type: quant-backtest`,
  - CLI JSON history includes `runType: quant-backtest`,
  - outputs do not leak `postgres://` or `password`.
- The temporary local production server was stopped after verification. A follow-up port check confirmed no listener remained on `49288`.

## Data Verification

- No live Postgres rows were written.
- Phase verification and deploy smoke were read-only.
- Run-type filtering uses a bound SQL prefix parameter.
- The local cache remained fresh; no tracked data files were changed.

## Strategy Test Result

- No short-term strategy generation, route math, ROI formula, playbook logic, scanner ranking, or trade simulation formula changed.
- Quant backtest formula behavior remains unchanged; this checkpoint only narrows persisted run history views by stored run id prefix.

## Production Deployment Verification

- Production deployment was intentionally skipped for this local-first checkpoint per the active user instruction: do not work on Vercel now; continue locally and update Vercel integration later.

## Known Risks

- Real non-empty filtered history still requires a configured `DATABASE_URL` or `POT_LOCAL_DATABASE_URL`.
- Filtering is based on the established `backtest:` and `quant-backtest:` run id prefixes.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Production remains behind local work until Vercel is resumed.

## Next Checkpoint

Continue local Phase 4 by adding persisted run type controls to `/backtest` when warehouse evidence is available, or by expanding quant backtest reporting while staying safe without credentials. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`92613ac31a91781e878d9ecc87ae3117a864aaf5`

## Git Tag

`phase-4-backtest-run-type-filters-local`
