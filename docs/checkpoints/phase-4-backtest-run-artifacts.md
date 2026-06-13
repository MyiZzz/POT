# Checkpoint: phase-4-backtest-run-artifacts

## Phase

Phase 4: Long-term quant signal engine.

## Objective

Make persisted backtest run evidence easier to hand off by adding run-scoped JSON and Markdown history artifacts without requiring Vercel or warehouse credentials during local development.

## Completed Work

- Added optional `runId` filtering to persisted backtest run summary reads.
- Pushed the `runId` filter down to the warehouse SQL query using bound parameters.
- Extended `buildBacktestRunHistoryReport` so JSON and Markdown history reports carry the selected `runId`.
- Extended `/api/backtest/history` with a `runId` query parameter.
- Added `run id` metadata to backtest run history Markdown output.
- Added per-row JSON and Markdown artifact links to the `/backtest` persisted run table.
- Kept the no-warehouse empty state unchanged except for the table column span.
- Added regression coverage for:
  - SQL-level run id filtering,
  - API run id propagation in JSON and Markdown skipped reports,
  - persisted run row artifact links on the backtest page.

## Changed Files

- `docs/checkpoints/phase-4-backtest-run-artifacts.md`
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

This checkpoint only reads existing `backtest_runs` / `backtest_trades` evidence and adds a query filter. It does not write Postgres rows or alter schemas.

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
npm.cmd run cli -- deploy smoke --url http://127.0.0.1:49258 --concurrency 1 --retry-count 1 --retry-delay-ms 250
```

## Verification Result

- Focused API test passed: 1 file, 2 tests.
- Focused backtest page test passed: 1 file, 3 tests.
- Focused DB test passed: 1 file, 41 tests.
- Typecheck passed.
- Full unit suite passed: 29 files, 266 tests.
- Lint passed with zero warnings.
- Production build passed.
- `phase verify --include-unit-tests` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials.
  - passed checks: `15`.
  - warnings: `0`.
  - blocked checks: `3`.
  - dry-run evidence included `1134` assets, `1134` market snapshots, `3616` exchange pairs, and `29` raw samples.
  - market-scope evidence included `3606` exchange pairs, `7568` item history rows, and `7568` daily market stats rows.
  - local cache freshness passed with cache age `47` minutes.
  - bounded Phase 1 unit suite passed: 11 files, 169 tests.

## UI / Browser Verification

- Local production server was started on port `49258` with temporary local refresh secrets.
- Local production `deploy smoke` returned:
  - smoke ok: `yes`.
  - phase 1 ready: `no`.
  - cache status: `fresh`.
  - cache age: `48` minutes.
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
  - `/api/backtest/history?limit=1&runId=backtest%3Aabc123` returns JSON with `runId: backtest:abc123`,
  - the skipped JSON report remains safe when `DATABASE_URL` is absent,
  - `/api/backtest/history?format=markdown&target=local&limit=1&runId=quant-backtest%3Axyz789` returns Markdown with `- run id: quant-backtest:xyz789`,
  - the Markdown report does not leak `postgres://` or `password`.
- The temporary local production server was stopped after verification. A follow-up port check confirmed no listener remained on `49258`.
- Persisted run row JSON/Markdown page links were verified through the mocked page unit test because this local machine has no configured warehouse runs.

## Data Verification

- No live Postgres rows were written.
- Phase verification and deploy smoke were read-only.
- The new `runId` filter uses bound SQL parameters.
- The local cache was fresh; no tracked data files were changed.

## Strategy Test Result

- No short-term strategy generation, route math, ROI formula, playbook logic, scanner ranking, or trade simulation formula changed.
- Quant backtest formula behavior remains unchanged; this checkpoint only improves handoff links for persisted run evidence.

## Production Deployment Verification

- Production deployment was intentionally skipped for this local-first checkpoint per the active user instruction: do not work on Vercel now; continue locally and update Vercel integration later.

## Known Risks

- Real per-run page links are only visible when the configured warehouse returns persisted runs.
- The route still returns summary-level run evidence, not full persisted trade details for a single run.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Production remains behind local work until Vercel is resumed.

## Next Checkpoint

Continue local Phase 4 by adding full persisted backtest run detail retrieval or warehouse-backed replay evidence once credentials are available. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`24e09fbed5b4acb43f6b10a970459ed7c63ff38f`

## Git Tag

`phase-4-backtest-run-artifacts-local`
