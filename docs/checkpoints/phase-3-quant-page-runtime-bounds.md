# Checkpoint: phase-3-quant-page-runtime-bounds

## Phase

Phase 3: Quant dashboard runtime hardening.

## Objective

Reduce `/quant` first-render cost while preserving current signal distribution, replay summary, CSV export, and backtest drilldown paths.

## Completed Work

- Added explicit page-level quant replay defaults:
  - `top=20`
  - `horizonHours=1`
  - `maxWindows=4`
- Changed `/quant` page replay from the heavier `top=80, maxWindows=12` default to those bounded page defaults.
- Kept the full source signal report for current signal browsing and category/family/label filters.
- Updated `Backtest CSV` and `Open backtest` links so they carry the same bounded replay parameters instead of falling through to heavier API defaults.
- Added a server-render unit test for the `/quant` page to lock the bounded replay parameters and links.

## Changed Files

- `docs/checkpoints/phase-3-quant-page-runtime-bounds.md`
- `src/app/quant/page.tsx`
- `src/lib/quant/view.ts`
- `tests/unit/quantPage.test.ts`

## Database Migrations

None.

This change only adjusts server-rendered page defaults and links. It does not write Postgres rows or alter schemas.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/quantPage.test.ts tests/unit/quantSignals.test.ts
npm.cmd --silent test
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent run build
git diff --check
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
curl.exe --max-time 45 --silent --show-error --output NUL --write-out "/quant status=%{http_code} start=%{time_starttransfer} total=%{time_total} bytes=%{size_download}\n" http://127.0.0.1:49173/quant
curl.exe --max-time 45 --silent --show-error --output NUL --write-out "/quant status=%{http_code} start=%{time_starttransfer} total=%{time_total} bytes=%{size_download}\n" http://127.0.0.1:49176/quant
```

## Verification Result

- Focused quant page/API tests passed: 2 files, 22 tests.
- Full unit suite passed: 26 files, 246 tests.
- Typecheck passed.
- Lint passed.
- Production build passed and still includes `/quant` plus `/api/quant/backtest`.
- `git diff --check` passed with only Git line-ending warnings for touched TypeScript files.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials.
  - passed checks: `15`.
  - warnings: `0`.
  - blocked checks: `3`.
  - local cache freshness passed with age `21` minutes.
  - bounded Phase 1 unit suite passed: 11 files, 166 tests.

## UI / Browser Verification

- Before this change, the local production route probe returned:
  - `/quant status=200 start=15.232239 total=15.242129 bytes=112270`
- After this change, the local production route probe returned:
  - `/quant status=200 start=9.186920 total=9.192743 bytes=111752`
- The final Phase 3 route probe returned HTTP 200 for all required pages:
  - `/dashboard status=200 start=7.687763 total=7.700216 bytes=72848`
  - `/scanner status=200 start=7.095512 total=7.101070 bytes=84969`
  - `/market status=200 start=0.405961 total=0.442525 bytes=513497`
  - `/market/poe2scout%3Adivine status=200 start=1.032408 total=1.043848 bytes=171566`
  - `/quant status=200 start=9.186920 total=9.192743 bytes=111752`
  - `/backtest status=200 start=2.448677 total=2.451948 bytes=46532`
  - `/sources status=200 start=1.684275 total=1.692403 bytes=135051`
- The `/quant` content probe confirmed:
  - `Quant signals`
  - `Signal replay`

## Data Verification

- No live Postgres rows were written.
- The heavier research backtest remains available through explicit API/query parameters.
- Page links now pass bounded replay parameters to avoid accidental heavy defaults from first-screen actions.

## Strategy Test Result

- No quant signal scoring formula, family classification, label calculation, or backtest engine logic changed.
- Only `/quant` page defaults and outgoing replay links changed.

## Production Deployment Verification

- Implementation commit `e5eb189d8af96878369425bcbb6837b80c37d863` was pushed to `origin/main`.
- Git tag `phase-3-quant-page-runtime-bounds-prod` was pushed.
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

- `/quant` still performs non-trivial server-side quant work and remains slower than the lightweight pages.
- The page-level replay is a bounded preview, not the full research replay. Heavy replay should be requested intentionally through API/backtest parameters.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and `CRON_SECRET or POE2ARB_REFRESH_SECRET`.

## Next Checkpoint

Continue Phase 3 hardening by reducing `/dashboard` and `/scanner` below the current 7 second local production response range, or by adding a durable UI smoke command that records the required Phase 3 route probes.

## Commit Hash

`e5eb189d8af96878369425bcbb6837b80c37d863`

## Git Tag

`phase-3-quant-page-runtime-bounds-prod`
