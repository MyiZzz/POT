# Checkpoint: phase-1-backtest-run-history

## Phase

Phase 1: Postgres research warehouse observability.

## Objective

Expose persisted backtest run history through a shared report model, CLI command, and Web API route so warehouse backtest evidence can be reviewed without rerunning the fixture replay.

## Completed Work

- Added `BacktestRunSummary` and read helpers for recent rows in `backtest_runs` joined to `backtest_trades`.
- Added a shared `buildBacktestRunHistoryReport` builder that returns a safe skipped report when the selected database target is not configured.
- Added Markdown rendering for backtest run history, including run id, type, time window, trade count, core performance metrics, and replay parameters.
- Added `npm run cli -- report backtests [--limit 20] [--local|--db-target remote|local] --format markdown|json`.
- Added `/api/backtest/history` with JSON by default and Markdown attachment support.
- Added unit coverage for DB row parsing, CLI no-DB output, and API no-DB JSON/Markdown output.

## Changed Files

- `docs/checkpoints/phase-1-backtest-run-history.md`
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

This checkpoint reads from `backtest_runs` and `backtest_trades`, which are already created by the existing warehouse migrations.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/db.test.ts tests/unit/cli.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent run cli -- report backtests --limit 3 --format markdown
npm.cmd --silent test -- tests/unit/db.test.ts tests/unit/cli.test.ts tests/unit/backtestApi.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent run cli -- report backtests --limit 3 --format json
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
git diff --check
npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes
npm.cmd exec --package vercel@54.9.1 -- vercel inspect https://pot-puce-seven.vercel.app
```

## Verification Result

- Focused DB/CLI/API tests passed: 3 files, 56 tests.
- Typecheck passed.
- Lint passed.
- `report backtests --limit 3 --format markdown` produced a safe skipped report with `DATABASE_URL is not configured.` and no credential leakage.
- `report backtests --limit 3 --format json` produced the same safe skipped state.
- Full unit suite passed: 23 files, 240 tests.
- Production build passed and includes `/api/backtest/history`.
- `git diff --check` passed with only Git line-ending warnings for tracked TypeScript files.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked and local cache freshness is stale.
  - blocked requirements remain `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and `CRON_SECRET or POE2ARB_REFRESH_SECRET`.
  - bounded Phase 1 unit suite passed: 11 files, 166 tests.

## Data Verification

- No live Postgres rows were written.
- The no-credential report path is verified by CLI and API tests.
- The warehouse read SQL and JSONB payload parsing are verified with a fake `Queryable` client.

## API Verification

- `/api/backtest/history` returns JSON by default.
- `/api/backtest/history?format=markdown` returns `text/markdown; charset=utf-8` with `backtest-run-history.md`.
- The API route reports missing `DATABASE_URL` or `POT_LOCAL_DATABASE_URL` without exposing connection strings or passwords.

## Strategy Test Result

- No strategy generation, ranking, graph search, backtest replay, ROI formula, wear calculation, liquidity filter, or playbook logic changed.
- This checkpoint only exposes persisted research evidence from warehouse tables.

## UI / Browser Verification

Not applicable for this checkpoint.

The change is CLI/API/report observability. Production build verification covered the app routes.

## Production Deployment Verification

- Implementation commit `d29d983eaf17af72cc2550e8dd87aeaec6ede6e9` was pushed to `origin/main`.
- Git tag `phase-1-backtest-run-history-prod` was pushed.
- Manual production deploy command was attempted:
  - `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
- Vercel deployment is externally blocked:
  - `Error: Your Team exceeded our fair use limits and has been blocked.`
  - `Learn More: http://vercel.link/fair-use`
- Production alias inspection still points to the previous ready deployment:
  - alias: `https://pot-puce-seven.vercel.app`
  - deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - deployment url: `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
  - created: `Fri Jun 12 2026 22:58:02 GMT+0800`

## Known Risks

- Live run history is visible only when the selected Postgres target is configured, reachable, and migrated.
- Production deployment remains dependent on the connected Vercel account accepting a new deploy.
- `phase verify` remains operationally blocked until production and local warehouse credentials plus protected cron secrets are configured.
- Production deployment remains externally blocked by the Vercel team fair-use limit, so the pushed implementation is not serving from the production alias yet.

## Next Checkpoint

Continue Phase 1/2 research-workspace work by adding richer persisted backtest drilldowns, or resolve the external Vercel/Postgres environment blockers.

## Commit Hash

`d29d983eaf17af72cc2550e8dd87aeaec6ede6e9`

## Git Tag

`phase-1-backtest-run-history-prod`
