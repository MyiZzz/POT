# Checkpoint: phase-1-latest-ingestion-run-status

## Phase

Phase 1: Postgres data foundation and ingestion observability.

## Objective

Expose the latest `ingestion_runs` status and error summary through database and ingestion status surfaces so persisted ingestion failures are visible to operators.

## Completed Work

- Added `latestIngestionRun` to `DatabaseOverview`.
- Read the latest ingestion run from `ingestion_runs` when the warehouse schema is complete.
- Normalized run timestamps, row counters, and JSON error messages for API-safe output.
- Exposed latest ingestion run id, status, mode, source, timestamps, row counts, and errors in CLI database status Markdown.
- Exposed latest ingestion status and error messages in ingestion status Markdown.
- Exposed remote/local latest ingestion run status and errors on the Sources page warehouse table.
- Added unit coverage for database overview latest-run mapping and Markdown error visibility.

## Changed Files

- `docs/checkpoints/phase-1-latest-ingestion-run-status.md`
- `src/app/sources/page.tsx`
- `src/cli/index.ts`
- `src/lib/db/migrations.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/db.test.ts`
- `tests/unit/ingestionStatus.test.ts`

## Database Migrations

None.

The `ingestion_runs` table and error column already exist. This checkpoint only reads and reports existing rows.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/db.test.ts tests/unit/ingestionStatus.test.ts tests/unit/dashboard.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
```

## Verification Result

- Targeted unit tests passed: 3 files, 48 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 22 files, 220 tests.
- Production build passed and generated the expected app/API route graph.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing environment configuration.
  - bounded Phase 1 unit suite passed: 11 files, 154 tests.

## Data Verification

- No cache files or Postgres rows were written.
- `readDatabaseOverview` now maps the latest `ingestion_runs` row into `latestIngestionRun`.
- Markdown status output now surfaces failed ingestion status and error messages without printing database URLs or password-shaped text.

## Strategy Test Result

No strategy generation, ranking, or execution-playbook logic changed in this checkpoint.

## UI / Browser Verification

No browser session was run. The Sources page changed server-rendered table rows only, and typecheck passed.

## Production Deployment Verification

- Implementation commit `b6f42c2e1f418bd33c93914e3a097d57733bd607` was pushed to `origin/main`.
- Git tag `phase-1-latest-ingestion-run-status-prod` was pushed.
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

- Latest ingestion run evidence is unavailable until `DATABASE_URL` or `POT_LOCAL_DATABASE_URL` is configured and the warehouse is reachable.
- Production Vercel deployment is still expected to remain externally blocked until the current team/account fair-use issue is resolved.

## Next Checkpoint

Continue Phase 1 by adding more live warehouse readiness evidence or resolving environment/deployment blockers.

## Commit Hash

`b6f42c2e1f418bd33c93914e3a097d57733bd607`

## Git Tag

`phase-1-latest-ingestion-run-status-prod`
