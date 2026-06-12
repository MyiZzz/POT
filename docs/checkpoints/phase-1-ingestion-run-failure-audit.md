# Checkpoint: phase-1-ingestion-run-failure-audit

## Phase

Phase 1: Postgres data foundation and ingestion run auditing.

## Objective

Make `ingestion_runs` track source ids and failed Postgres persistence attempts instead of losing failure evidence after transaction rollback.

## Completed Work

- Added a canonical source-id summary for persisted ingestion runs.
- Wrote `source_id` into `ingestion_runs` when a market state persist starts.
- Cleared stale `errors` when an ingestion run starts or completes successfully.
- Recorded failed ingestion runs after rollback with `status = 'failed'`.
- Stored a JSON error summary in `ingestion_runs.errors`.
- Redacted database URLs from persisted error messages.
- Added unit coverage for rollback ordering, failed-run persistence, source-id capture, and secret-safe error storage.

## Changed Files

- `docs/checkpoints/phase-1-ingestion-run-failure-audit.md`
- `src/lib/db/postgresStore.ts`
- `tests/unit/db.test.ts`

## Database Migrations

None.

The `ingestion_runs` table already has `source_id` and `errors` columns. This checkpoint only populates and updates those existing fields.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/db.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent test
npm.cmd --silent run lint
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes
npm.cmd exec --package vercel@54.9.1 -- vercel inspect https://pot-puce-seven.vercel.app
```

## Verification Result

- DB unit tests passed: 1 file, 37 tests.
- Typecheck passed.
- Full unit suite passed: 22 files, 219 tests.
- Lint passed.
- Production build passed and generated the expected app/API route graph.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing environment configuration.
  - bounded Phase 1 unit suite passed: 11 files, 153 tests.

## Data Verification

- No cache files or Postgres rows were written.
- The new failure-path test simulates a market snapshot upsert failure and verifies:
  - rollback happens before writing the failed ingestion run,
  - `mode` and `source_id` are recorded,
  - errors are JSON-encoded,
  - database URLs and secrets are not persisted in the error payload.

## Strategy Test Result

No strategy generation, ranking, or execution-playbook logic changed in this checkpoint.

## UI / Browser Verification

No browser UI changed.

## Production Deployment Verification

- Pushed `main` to GitHub with implementation commit `f1d5aa3`.
- Pushed tag `phase-1-ingestion-run-failure-audit-prod`.
- Manual Vercel production deployment for `f1d5aa3` did not start:
  - command: `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
  - result: `Your Team exceeded our fair use limits and has been blocked.`
  - Vercel help URL: `http://vercel.link/fair-use`
- Production alias inspection still points to the older deployment:
  - alias: `https://pot-puce-seven.vercel.app`
  - deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - deployment URL: `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
  - created: `Fri Jun 12 2026 22:58:02 GMT+0800`
- The connected Vercel production deployment has not been updated to `f1d5aa3` because of the account/team fair-use block.

## Known Risks

- If the database connection is fully unavailable after rollback, the failure audit row may also fail to write; the implementation preserves the original ingestion error in that case.
- Production Vercel deployment is still expected to remain externally blocked until the current team/account fair-use issue is resolved.

## Next Checkpoint

Continue Phase 1 by improving live warehouse evidence or by resolving the environment/deployment blockers.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-ingestion-run-failure-audit-prod`
