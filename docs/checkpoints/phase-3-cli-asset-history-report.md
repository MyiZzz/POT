# Phase 3 CLI Asset History Report

Date: 2026-06-25
Phase: Phase 3
Git tag: `phase-3-cli-asset-history-report`
Code commit: `38a59faf1a249e00a400a283715eedd396e1cb2a`

## Objective

Expose the existing market asset history report through the first-class CLI report surface so asset detail history can be exported without opening the web API.

## Completed Work

- Added `npm run cli -- report asset-history <assetKey> --format markdown|json|csv`.
- Accepted both raw asset keys such as `poe2scout:divine` and URL-encoded keys such as `poe2scout%3Adivine`.
- Reused existing asset research, Markdown, CSV, and not-found report helpers.
- Added CLI help and regression coverage for the JSON output path.
- Updated supported-format help text to include asset history reports.
- Updated the existing POT heartbeat automation to resume this thread daily at 06:08 after the expected 06:00 network interruption window.
- Used parallel explorer agents to confirm the Vercel failure is external and to identify the next Phase 1 verifier improvement candidate.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`

## Database Migrations

- None

## Commands Run

- `npm.cmd test -- tests/unit/cli.test.ts -t "asset history|market assets|source health CSV output|unknown report"`
- `npm.cmd --silent run cli -- report asset-history poe2scout%3Adivine --format json`
- `git diff --check`
- `npm.cmd run typecheck`
- `npm.cmd run lint`
- `npm.cmd test`
- `npm.cmd run build`
- Added-line secret keyword scan for the changed files.
- `git ls-files .env.local .env .vercel node_modules .next data/market-state.json data/latest-strategies.json data/latest-backtest.json`

## Verification Result

- Focused CLI regression passed: 1 file, 5 tests, 57 skipped.
- Asset history JSON CLI smoke returned `ok: true` for `poe2scout:divine` with hourly, daily OHLC, and volume history arrays.
- `git diff --check` passed.
- Typecheck passed.
- Lint passed.
- Full test suite passed: 35 files, 432 tests.
- Production build passed.
- Added-line secret keyword scan found no new secrets.
- Sensitive file check found no tracked local env, Vercel, build, dependency, or cache artifacts.

## Strategy Test Result

- Not applicable; this change exposes existing asset history research data through the CLI report group.

## UI/Browser Verification

- Browser verification not run; this is a CLI report surface that reuses the existing asset history API/report helpers and is covered by CLI tests plus production build.

## Known Risks

- Local runtime readiness remains warning because Docker CLI is not installed on this machine.
- Local sync audit remains blocked until Docker/local Postgres and `POT_LOCAL_DATABASE_URL` are configured.
- Production deployment remains blocked by missing GitHub secret `VERCEL_TOKEN`; Vercel deployment will not start until that external secret exists.
- The refresh workflow is also failing against production with Vercel HTTP 402 `DEPLOYMENT_DISABLED`, which is an external project/account state.

## Next Checkpoint

- Consider making `phase verify --local-only` run the existing bounded Phase 1 unit suite by default, or continue expanding first-class CLI reports while the external Vercel/local Postgres prerequisites are resolved.
