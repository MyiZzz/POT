# Checkpoint: phase-3-scanner-page-data-split

## Phase

Phase 3: Scanner runtime hardening.

## Objective

Reduce `/scanner` first-render cost by removing its dependency on the dashboard data loader while preserving strategy detail, filters, graph audit evidence, and the manual candidate table.

## Completed Work

- Replaced `/scanner` use of `getDashboardData()` with scanner-specific loading.
- Scanner now reads only:
  - market state,
  - latest cached strategies,
  - dry-run strategy evidence and graph audit.
- Avoided unrelated scanner first-render work from dashboard-only data:
  - ingestion status,
  - dashboard backtest summary,
  - quant signal report,
  - quant signal replay.
- Preserved fallback behavior for legacy cached strategies without execution economics.
- Added a server-render unit test proving the scanner page still renders detail, filters, candidate evidence, and graph audit text.

## Changed Files

- `docs/checkpoints/phase-3-scanner-page-data-split.md`
- `src/app/scanner/page.tsx`
- `tests/unit/scannerPage.test.ts`

## Database Migrations

None.

This is a read-only page data-loading change. It does not write Postgres rows or alter schemas.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/scannerPage.test.ts tests/unit/dashboard.test.ts
npm.cmd --silent test
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent run build
git diff --check
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
npm.cmd --silent run cli -- deploy smoke --url http://127.0.0.1:49181 --timeout-ms 30000 --retry-count 0 --concurrency 1 --format markdown
curl.exe --max-time 30 --silent --show-error --output .\tmp-scanner-49180.html --write-out "scanner status=%{http_code} start=%{time_starttransfer} total=%{time_total} bytes=%{size_download}\n" http://127.0.0.1:49180/scanner
```

## Verification Result

- Focused scanner/dashboard tests passed: 2 files, 8 tests.
- Full unit suite passed: 27 files, 247 tests.
- Typecheck passed.
- Lint passed.
- Production build passed and still includes `/scanner`.
- `git diff --check` passed with only Git line-ending warnings for touched TypeScript files.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials.
  - passed checks: `15`.
  - warnings: `0`.
  - blocked checks: `3`.
  - local cache freshness passed with age `49` minutes.
  - bounded Phase 1 unit suite passed: 11 files, 166 tests.

## UI / Browser Verification

- Local production server was started with `npm.cmd run start -- --hostname 0.0.0.0 --port 49180`.
- Direct `/scanner` probe returned:
  - status: `200`
  - time to first byte: `1.026366s`
  - total: `1.033842s`
  - bytes: `84969`
- HTML contained:
  - `Market Scanner`
  - `current candidates`
  - `Manual playbook`
  - `Top manual strategy candidates`
- Previous Phase 3 smoke route evidence before this change showed `/scanner` around `6-7s`.
- Local production `deploy smoke` against port `49181` returned:
  - smoke ok: `yes`
  - phase 1 ready: `no`
  - `/scanner`: HTTP 200, pass, `1176ms`
- Phase 1 readiness is expected to remain `no` locally because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## Data Verification

- No live Postgres rows were written.
- Scanner still uses the same dry-run strategy generation and latest cached strategy fallback rules.
- Dashboard data loading remains unchanged for the dashboard.

## Strategy Test Result

- No strategy generation, route math, ROI formula, playbook logic, backtest ranking, or quant signal calculation changed.
- Scanner page now avoids unrelated quant/backtest/ingestion calculations but still renders the same strategy evidence.

## Production Deployment Verification

- Implementation commit `ec45565d8ada66d447376d5e6bda22ba41959778` was pushed to `origin/main`.
- Git tag `phase-3-scanner-page-data-split-prod` was pushed.
- Manual production deploy command was attempted:
  - `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
- Vercel deployment is externally blocked:
  - `Error: Your Team exceeded our fair use limits and has been blocked.`
- Production alias inspection still points to the previous ready deployment:
  - alias: `https://pot-puce-seven.vercel.app`
  - deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - deployment url: `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
  - created: `Fri Jun 12 2026 22:58:02 GMT+0800`

## Known Risks

- `/scanner` still includes the interactive client strategy table; the server response is now fast, but client hydration cost was not measured.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and `CRON_SECRET or POE2ARB_REFRESH_SECRET`.
- Vercel production deployment may remain blocked by the connected team's fair-use state.

## Next Checkpoint

Continue Phase 3 hardening by applying the same page-specific data-loading pattern to `/dashboard` or by adding visual/layout smoke checks for scanner filters and detail panels.

## Commit Hash

`ec45565d8ada66d447376d5e6bda22ba41959778`

## Git Tag

`phase-3-scanner-page-data-split-prod`
