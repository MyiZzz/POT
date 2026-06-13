# Checkpoint: phase-4-backtest-run-detail

## Phase

Phase 4: Long-term quant signal engine.

## Objective

Add full persisted backtest run detail retrieval so run-scoped artifacts can include stored trade evidence, while keeping local development safe without warehouse credentials or Vercel deployment.

## Completed Work

- Added `BacktestTradeDetail` and `BacktestRunDetail` read models.
- Added `readBacktestRunDetailWithClient` and `readBacktestRunDetailFromPostgres`.
- Reused the existing persisted run summary query for run metadata.
- Added a bounded, parameterized trade payload query:
  - `run_id = $1`,
  - `LIMIT $2`,
  - ordered by `trade_index`.
- Added truncation detection by reading `tradeLimit + 1` rows.
- Added `buildBacktestRunDetailReport` with safe skipped states for:
  - missing `runId`,
  - absent `DATABASE_URL` / `POT_LOCAL_DATABASE_URL`.
- Extended `/api/backtest/history` with detail mode through `includeTrades=true` or `detail=true`.
- Added JSON and Markdown detail artifact responses.
- Updated `/backtest` persisted run row links to request detail artifacts with `includeTrades=true&tradeLimit=500`.
- Added Markdown output for single-run detail artifacts with summary and trade tables.
- Added regression tests for:
  - DB detail retrieval and truncation,
  - API detail JSON and Markdown skipped reports,
  - page links pointing at detail artifacts.

## Changed Files

- `docs/checkpoints/phase-4-backtest-run-detail.md`
- `src/app/api/backtest/history/route.ts`
- `src/app/backtest/page.tsx`
- `src/lib/db/researchStore.ts`
- `src/lib/reports/backtestHistory.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/backtestApi.test.ts`
- `tests/unit/backtestPage.test.ts`
- `tests/unit/db.test.ts`

## Database Migrations

None.

This checkpoint only reads existing `backtest_runs` and `backtest_trades` rows. It does not write Postgres rows or alter schemas.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/backtestApi.test.ts
npm.cmd --silent test -- tests/unit/backtestPage.test.ts
npm.cmd --silent test -- tests/unit/db.test.ts
npm.cmd run typecheck
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- deploy smoke --url http://127.0.0.1:49268 --concurrency 1 --retry-count 1 --retry-delay-ms 250
```

## Verification Result

- Focused API test passed: 1 file, 4 tests.
- Focused backtest page test passed: 1 file, 3 tests.
- Focused DB test passed: 1 file, 42 tests.
- Typecheck passed.
- Full unit suite passed: 29 files, 269 tests.
- Lint passed with zero warnings.
- Production build passed.
- `phase verify --include-unit-tests` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials.
  - passed checks: `15`.
  - warnings: `0`.
  - blocked checks: `3`.
  - dry-run evidence included `1134` assets, `1117` market snapshots, `3616` exchange pairs, and `29` raw samples.
  - row count audit included `1117` market snapshots, `3616` exchange pairs, `7453` item history rows, and `7453` daily market stats rows.
  - market-scope evidence included `1134` market snapshots, `3606` exchange pairs, `7568` item history rows, and `7568` daily market stats rows.
  - local cache freshness passed with cache age `58` minutes.
  - bounded Phase 1 unit suite passed: 11 files, 170 tests.

## UI / Browser Verification

- Local production server was started on port `49268` with temporary local refresh secrets.
- Local production `deploy smoke` returned:
  - smoke ok: `yes`.
  - phase 1 ready: `no`.
  - cache status: `fresh`.
  - cache age: `59` minutes.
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
  - `/api/backtest/history?includeTrades=true&tradeLimit=12&runId=backtest%3Aabc123` returns JSON with `runId: backtest:abc123` and `tradeLimit: 12`,
  - skipped JSON detail reports remain safe when `DATABASE_URL` is absent,
  - `/api/backtest/history?includeTrades=1&format=markdown&target=local&tradeLimit=4&runId=quant-backtest%3Axyz789` returns `# Backtest Run Detail`,
  - detail Markdown includes `- run id: quant-backtest:xyz789` and `- trade limit: 4`,
  - the Markdown detail report does not leak `postgres://` or `password`.
- The temporary local production server was stopped after verification. A follow-up port check confirmed no listener remained on `49268`.
- Real non-empty detail artifacts require a configured warehouse; local no-credential behavior was verified through skipped API responses and mocked DB unit tests.

## Data Verification

- No live Postgres rows were written.
- Phase verification and deploy smoke were read-only.
- Detail retrieval uses bound SQL parameters for both run id and trade limit.
- The local cache was fresh; no tracked data files were changed.

## Strategy Test Result

- No short-term strategy generation, route math, ROI formula, playbook logic, scanner ranking, or trade simulation formula changed.
- Quant backtest formula behavior remains unchanged; this checkpoint only reads persisted run/trade evidence.

## Production Deployment Verification

- Production deployment was intentionally skipped for this local-first checkpoint per the active user instruction: do not work on Vercel now; continue locally and update Vercel integration later.

## Known Risks

- Real trade detail artifacts require a configured `DATABASE_URL` or `POT_LOCAL_DATABASE_URL`.
- Detail artifacts are bounded by `tradeLimit` and report `truncated: true` when stored trades exceed the artifact limit.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Production remains behind local work until Vercel is resumed.

## Next Checkpoint

Continue local Phase 4 by adding persisted run detail presentation on `/backtest` once a warehouse is available, or by adding CLI detail export coverage that remains safe without credentials. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`9d4c791ae329fc28a7903ac10f7d9a96194d174d`

## Git Tag

`phase-4-backtest-run-detail-local`
