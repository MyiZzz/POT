# Checkpoint: phase-2-backtest-api-markdown

## Phase

Phase 2: backtest reporting and production verification.

## Objective

Expose the short-term strategy backtest summary through the Web API as a reader-readable Markdown report while keeping JSON as the default response.

## Completed Work

- Added `format=markdown` / `format=md` support to `/api/backtest`.
- Kept `/api/backtest` JSON as the default response.
- Added `text/markdown` and attachment headers for the backtest report.
- Added a stable `# Backtest Summary` heading to the shared backtest Markdown renderer.
- Extended production smoke to verify `/api/backtest?format=markdown`.
- Updated backtest and production smoke unit tests.
- Documented the API format in `docs/backtesting.md` and the smoke probe in `docs/deployment.md`.

## Changed Files

- `docs/backtesting.md`
- `docs/checkpoints/phase-2-backtest-api-markdown.md`
- `docs/deployment.md`
- `src/app/api/backtest/route.ts`
- `src/lib/ingestion/productionSmoke.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/backtest.test.ts`
- `tests/unit/productionSmoke.test.ts`

## Runtime Data Updated

No runtime market data was intentionally changed by this checkpoint.

## Database Migrations

None.

This checkpoint only changes read-only backtest report rendering and smoke verification.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/backtest.test.ts tests/unit/productionSmoke.test.ts
npm.cmd --silent run cli -- backtest --format markdown
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
git diff --check
git diff -- . | Select-String -Pattern 'postgres://|postgresql://|sk-[A-Za-z0-9]|xox[baprs]-|gh[pousr]_[A-Za-z0-9]|vercel_[A-Za-z0-9]|DATABASE_URL\\s*='
```

## Verification Result

- Backtest API and production smoke tests passed: 2 files, 9 tests.
- CLI backtest Markdown exited `0` and rendered `# Backtest Summary`, by-type rows, and false-positive evidence.
- Full unit suite passed: 18 files, 180 tests.
- Typecheck passed.
- Lint passed.
- Production build passed and route table included `/api/backtest`.
- `git diff --check` passed.
- Diff secret scan only reported Git line-ending warnings; no credential URLs or tokens were introduced.

## Strategy Test Result

- Backtest tests still prove bounded replay metrics, no-look-ahead opening logic, by-type Markdown evidence, and false-positive evidence.
- Production smoke now verifies the read-only backtest Markdown report alongside ingestion, market, strategy benchmark, and protected refresh endpoints.

## UI / Browser Verification

No browser UI changed. `npm.cmd --silent run build` verified the app and API route graph.

## Known Risks

- The MVP backtest still uses fixture/stored snapshot replay and is not proof of profitability.
- Production Phase 1 warehouse readiness remains blocked until `DATABASE_URL` and sync targets are configured.
- The API does not write cache or Postgres rows.

## Next Checkpoint

Deploy this backtest API report update, then verify production `/api/backtest?format=markdown`, production smoke, and Phase 1 verification.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-2-backtest-api-markdown-prod`
