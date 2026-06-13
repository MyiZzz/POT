# Checkpoint: phase-3-dashboard-first-screen-performance

## Phase

Phase 3: Dashboard first-screen UI hardening.

## Objective

Make `/dashboard` return reliably in local production runtime verification while keeping the first screen a real operating dashboard with ingestion, quant, and manual strategy evidence.

## Completed Work

- Bounded the dashboard quant replay workload with exported constants for signal report size, backtest trade count, and replay windows.
- Started persisted strategy, backtest, and ingestion status reads in parallel with market-state loading.
- Replaced the interactive dashboard `StrategyTable` with a server-rendered top manual candidates preview and linked deeper filtering to `/scanner`.
- Changed automatic Blob storage selection so local Vercel tokens from `.env.local` no longer force local production pages to read remote Blob storage.
- Kept Vercel production Blob behavior enabled when `VERCEL=1`, and kept explicit local Blob opt-in through `POE2ARB_STORAGE=blob`.
- Added a bounded Blob read timeout with `AbortSignal` so slow remote reads fall back instead of hanging page rendering.
- Added unit coverage for dashboard replay bounds, local/production Blob storage selection, and slow Blob read abort behavior.

## Changed Files

- `docs/checkpoints/phase-3-dashboard-first-screen-performance.md`
- `src/app/page.tsx`
- `src/lib/dashboard.ts`
- `src/lib/storage/fileStore.ts`
- `tests/unit/dashboard.test.ts`
- `tests/unit/fileStore.test.ts`
- `tests/unit/refresh.test.ts`

## Database Migrations

None.

This change only reads existing cache, Blob, and ingestion status data. It does not write Postgres rows or alter schemas.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/fileStore.test.ts tests/unit/dashboard.test.ts
npm.cmd --silent test -- tests/unit/fileStore.test.ts tests/unit/refresh.test.ts tests/unit/dashboard.test.ts
npm.cmd --silent test
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent run build
git diff --check
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
curl.exe --max-time 30 --silent --show-error --output .\tmp-dashboard-49171.html --write-out "dashboard status=%{http_code} start=%{time_starttransfer} total=%{time_total} bytes=%{size_download}\n" http://127.0.0.1:49171/dashboard
```

## Verification Result

- Focused storage/dashboard tests passed: 2 files, 8 tests.
- Focused storage/refresh/dashboard tests passed: 3 files, 19 tests.
- Full unit suite passed: 25 files, 244 tests.
- Typecheck passed.
- Lint passed.
- Production build passed and still includes `/dashboard`.
- `git diff --check` passed with only Git line-ending warnings for tracked TypeScript files.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because backfill preview, remote sync, local sync, and protected cron readiness remain blocked.
  - local cache freshness remains stale.
  - blocked requirements remain `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and `CRON_SECRET or POE2ARB_REFRESH_SECRET`.
  - bounded Phase 1 unit suite passed: 11 files, 166 tests.

## UI / Browser Verification

- Local production server was started with `npm.cmd run start -- --hostname 0.0.0.0 --port 49171`.
- Runtime probe for `http://127.0.0.1:49171/dashboard` returned HTTP 200.
- Probe evidence after the storage and dashboard changes:
  - status: `200`
  - time to first byte: `7.355582s`
  - total: `7.376508s`
  - bytes: `72750`
- HTML contained:
  - `Ingestion operations`
  - `Long-term quant`
  - `Top manual strategy candidates`
- The final probe produced no Blob fallback warnings in stderr.
- Before this change, local production `/dashboard` timed out at 60s with zero bytes because `.env.local` Blob credentials forced request-time remote storage reads.
- During debugging, the first bounded Blob-timeout version returned in about 8.9s but still emitted fallback warnings; local auto-file storage removed that local-only delay.

## Data Verification

- No live Postgres rows were written.
- Local production dashboard now reads the local file cache by default unless `POE2ARB_STORAGE=blob` is explicitly set.
- Vercel production runtime still uses Blob storage automatically when `VERCEL=1` and Blob credentials are configured.
- Slow Blob reads are abortable and fall back to the next safe cache path instead of hanging indefinitely.

## Strategy Test Result

- No strategy generation, route math, ROI formula, wear calculation, liquidity filter, playbook logic, or persistence write path changed.
- Dashboard quant replay is still present but bounded for first-screen rendering.
- Deeper interactive manual strategy filtering remains available through `/scanner`.

## Production Deployment Verification

- Implementation commit `e735ae5c1a255f8d515dd7bbc77c0b247b6319cd` was pushed to `origin/main`.
- Git tag `phase-3-dashboard-first-screen-performance-prod` was pushed.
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

- `/dashboard` still performs non-trivial server-side quant work; the local production response is now reliable but not lightweight.
- Vercel production data depends on valid Blob credentials and, for warehouse evidence, configured database credentials.
- `phase verify` remains operationally blocked until production and local warehouse credentials plus protected cron secrets are configured.
- Production deployment may remain blocked by the connected Vercel team's fair-use status.

## Next Checkpoint

Continue Phase 3 UI hardening by moving heavier dashboard quant replay exploration behind an API/client drilldown or cached report path if the first-screen target needs to drop below the current local production response time.

## Commit Hash

`e735ae5c1a255f8d515dd7bbc77c0b247b6319cd`

## Git Tag

`phase-3-dashboard-first-screen-performance-prod`
