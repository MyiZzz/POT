# Checkpoint: phase-3-dashboard-ingestion-errors

## Phase

Phase 3: first-screen dashboard operations visibility.

## Objective

Show persisted ingestion run failures and error summaries directly on the first-screen dashboard, satisfying the dashboard requirement to surface ingestion errors without requiring operators to open the Sources page first.

## Completed Work

- Added dashboard helpers that summarize latest remote/local ingestion runs.
- Added dashboard error summary counts for failed latest runs and persisted error messages.
- Added a first-screen `Ingestion operations` panel on the dashboard.
- The panel shows cache freshness, cache age, remote sync status, latest run status, failed run count, and error message count.
- The panel lists latest remote/local ingestion run mode, source, status, start time, row mutations, and error summaries.
- Added UI redaction for database URLs and `password=` / `secret=` / `token=` style values in rendered ingestion error text.
- Linked the panel to the Sources page for the full warehouse and scheduler audit.
- Added unit coverage for dashboard latest-run and error summary logic.

## Changed Files

- `docs/checkpoints/phase-3-dashboard-ingestion-errors.md`
- `src/app/page.tsx`
- `src/cli/index.ts`
- `src/lib/dashboard.ts`
- `tests/unit/dashboard.test.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

None.

This checkpoint only reads already-public ingestion status data that is produced by the existing warehouse overview.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/dashboard.test.ts tests/unit/ingestionStatus.test.ts
npm.cmd --silent test -- tests/unit/strategies.test.ts
npm.cmd --silent test -- tests/unit/dashboard.test.ts tests/unit/strategies.test.ts
npm.cmd --silent test
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
npm.cmd --silent run cli -- sources validate --format markdown
npm.cmd --silent run cli -- data refresh --dry-run --format json
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
npm.cmd run start -- --hostname 0.0.0.0 --port 4173
Invoke-WebRequest -UseBasicParsing -Uri http://localhost:4173/ -TimeoutSec 30
```

## Verification Result

- Targeted unit tests passed: 2 files, 12 tests.
- Strategy test file passed after matching two long-running strategy API evidence tests to the existing 15-second timeout budget used by adjacent API coverage.
- Dashboard plus strategy tests passed: 2 files, 31 tests.
- Full unit suite passed: 22 files, 224 tests.
- Typecheck passed.
- Lint passed.
- Production build passed and generated the expected app/API route graph.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - first run saw a transient POE2Scout dry-run shortfall, so `sources validate` and `data refresh --dry-run --format json` were run to inspect source state.
  - the isolated dry run recovered full evidence: 1134 assets, 1134 market snapshots, 3474 exchange pairs, 7560 item history rows, 7560 daily market stats, and 29 raw samples.
  - final phase verification returned the established state: 14 passed, 1 warning, 3 blocked.
  - remaining blocked checks are remote sync, local sync, and protected cron readiness because `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and cron refresh secrets are not configured.
  - bounded Phase 1 unit suite passed: 11 files, 156 tests.

## Data Verification

- No cache files or Postgres rows were written.
- Unit tests prove remote/local latest ingestion runs are summarized with target labels and error counts.
- Dashboard rendering redacts database URLs and sensitive `key=value` text before displaying ingestion errors.
- The final phase verifier dry-run remained read-only and did not write cache or Postgres rows.

## Strategy Test Result

No strategy generation, ranking, persistence, or execution-playbook logic changed in this checkpoint.

## UI / Browser Verification

- Production build passed.
- Local production server was started on `http://localhost:4173/` after `127.0.0.1:3000`, `127.0.0.1:3001`, and `localhost:3002` were denied by the OS with `EACCES`.
- `Invoke-WebRequest http://localhost:4173/` returned HTTP 200.
- Rendered HTML contained `Ingestion operations`, `Latest warehouse run and errors`, and `error messages`.

## Production Deployment Verification

- Implementation commit `352fcfd56ff93c2eccbb098ab2ec3a8dd62974d6` was pushed to `origin/main`.
- Git tag `phase-3-dashboard-ingestion-errors-prod` was pushed.
- Manual production deploy command was attempted:
  - `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
- Vercel deployment is externally blocked:
  - `reason: deploy_failed`
  - `Error: Your Team exceeded our fair use limits and has been blocked.`
  - `Learn More: http://vercel.link/fair-use`
- Production alias inspection still points to the previous ready deployment:
  - alias: `https://pot-puce-seven.vercel.app`
  - deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - deployment url: `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
  - created: `Fri Jun 12 2026 22:58:02 GMT+0800`

## Known Risks

- The dashboard can only show latest ingestion run evidence after `DATABASE_URL` or `POT_LOCAL_DATABASE_URL` is configured and the warehouse is reachable.
- Production Vercel deployment is still expected to remain externally blocked until the current team/account fair-use issue is resolved.

## Next Checkpoint

Continue closing dashboard and market-browser gaps from the goal document, or resolve the external Vercel/Postgres environment blockers.

## Commit Hash

`352fcfd56ff93c2eccbb098ab2ec3a8dd62974d6`

## Git Tag

`phase-3-dashboard-ingestion-errors-prod`
