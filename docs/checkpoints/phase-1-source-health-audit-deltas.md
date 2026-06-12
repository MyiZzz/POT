# Checkpoint: phase-1-source-health-audit-deltas

## Phase

Phase 1: Postgres data foundation and warehouse audit verification.

## Objective

Make persisted `source_health` rows visible in database status, local/remote sync comparison, sync-pull safety reports, and Phase 1 verification evidence.

## Completed Work

- Added `sourceHealthRows` to the Postgres `DatabaseOverview` model.
- Counted `source_health` rows in warehouse overview reads.
- Added `sourceHealth` row deltas to local-vs-warehouse audit comparisons.
- Added `sourceHealth` row deltas to sync-pull comparisons and Markdown reports.
- Exposed source health row counts and deltas in CLI database/audit output.
- Exposed source health row counts and deltas on the Sources warehouse status page.
- Added Phase 1 verifier evidence for source health row counts.
- Added unit coverage for source-health-only sync-pull row deltas and report output.

## Changed Files

- `docs/checkpoints/phase-1-source-health-audit-deltas.md`
- `src/app/sources/page.tsx`
- `src/cli/index.ts`
- `src/lib/db/audit.ts`
- `src/lib/db/migrations.ts`
- `src/lib/db/syncPull.ts`
- `src/lib/ingestion/phase1Verification.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/dashboard.test.ts`
- `tests/unit/db.test.ts`
- `tests/unit/ingestionStatus.test.ts`
- `tests/unit/phaseVerification.test.ts`
- `tests/unit/syncPull.test.ts`

## Database Migrations

None.

The `source_health` table already exists and is already written by ingestion. This checkpoint only reads, compares, and reports its row count.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/db.test.ts tests/unit/syncPull.test.ts tests/unit/ingestionStatus.test.ts tests/unit/dashboard.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent test -- tests/unit/db.test.ts tests/unit/syncPull.test.ts tests/unit/ingestionStatus.test.ts tests/unit/dashboard.test.ts tests/unit/cli.test.ts
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes
npm.cmd exec --package vercel@54.9.1 -- vercel inspect https://pot-puce-seven.vercel.app
```

## Verification Result

- Targeted unit tests passed: 5 files, 64 tests.
- Phase verifier related unit tests passed: 5 files, 77 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 22 files, 218 tests.
- Production build passed and generated the expected app/API route graph.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing environment configuration.
  - bounded Phase 1 unit suite passed: 11 files, 152 tests.
  - row count audit now includes `source health rows: 3`.

## Data Verification

- No cache files or Postgres rows were written.
- Warehouse overview now reads `source_health` row counts when required tables exist.
- Missing `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` still block live remote/local warehouse comparison.

## Strategy Test Result

The full unit suite still includes strategy verification. No strategy generation, ranking, or execution-playbook logic changed in this checkpoint.

## UI / Browser Verification

No browser session was run for this checkpoint. The Sources page changed only server-rendered table rows, and production build verification passed.

## Production Deployment Verification

- Pushed `main` to GitHub with implementation commit `5c3a97f`.
- Pushed tag `phase-1-source-health-audit-deltas-prod`.
- Manual Vercel production deployment for `5c3a97f` did not start:
  - command: `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
  - result: `Your Team exceeded our fair use limits and has been blocked.`
  - Vercel help URL: `http://vercel.link/fair-use`
- Production alias inspection still points to the older deployment:
  - alias: `https://pot-puce-seven.vercel.app`
  - deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - deployment URL: `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
  - created: `Fri Jun 12 2026 22:58:02 GMT+0800`
- The connected Vercel production deployment has not been updated to `5c3a97f` because of the account/team fair-use block.

## Known Risks

- Live warehouse status cannot show the new `sourceHealthRows` count until `DATABASE_URL` or `POT_LOCAL_DATABASE_URL` is configured and reachable.
- Production Vercel deployment is still expected to remain externally blocked until the current team/account fair-use issue is resolved.

## Next Checkpoint

Continue Phase 1 by resolving environment blockers or adding more warehouse readiness evidence once database access is available.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-source-health-audit-deltas-prod`
