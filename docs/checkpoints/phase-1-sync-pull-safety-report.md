# Checkpoint: phase-1-sync-pull-safety-report

## Phase

Phase 1: Postgres data foundation and local/remote sync verification.

## Objective

Make `sync pull` Markdown output audit-ready so operators can see whether a pulled warehouse state should be merged, skipped, investigated, or written before any local cache mutation.

## Completed Work

- Moved `syncPullMarkdown` from the CLI into the shared Markdown report layer.
- Added an explicit `Write Safety` table for sync-pull comparison status, recommended action, recommended write mode, actual write status, snapshot delta, and hash match.
- Added a `Row Deltas` table showing pulled-minus-local counts for market snapshots, exchange pairs, item history, daily stats, and raw samples.
- Added a `Recommended Next Step` section to surface the exact merge/skip/investigate guidance from the sync-pull comparison.
- Added direct unit coverage for the audit-ready sync-pull Markdown report.
- Added CLI coverage for safe Markdown output when `sync pull --from remote` is blocked by missing `DATABASE_URL`.
- Documented the richer `sync pull` Markdown report in the README.

## Changed Files

- `README.md`
- `docs/checkpoints/phase-1-sync-pull-safety-report.md`
- `src/cli/index.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/cli.test.ts`
- `tests/unit/syncPull.test.ts`

## Database Migrations

None.

This checkpoint only changes read-only sync-pull reporting and tests. It does not write cache files or Postgres rows.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/syncPull.test.ts
npm.cmd --silent test -- tests/unit/cli.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent run cli -- sync pull --from remote --format markdown
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes
npm.cmd exec --package vercel@54.9.1 -- vercel inspect https://pot-puce-seven.vercel.app
```

## Verification Result

- Sync-pull tests passed: 1 file, 12 tests.
- CLI tests passed: 1 file, 5 tests.
- Typecheck passed.
- Lint passed.
- `sync pull --from remote --format markdown` produced an ops-safe report and exited with code 1 because `DATABASE_URL` is not configured.
- Full unit suite passed: 22 files, 217 tests.
- Production build passed and generated the expected app/API route graph.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing environment configuration.
  - bounded Phase 1 unit suite passed: 11 files, 151 tests.

## Data Verification

- The new report is read-only and renders the existing `SyncPullResult` comparison without altering sync-pull decisions.
- Missing `DATABASE_URL` remains a hard stop for remote warehouse pulls.
- Missing `POT_LOCAL_DATABASE_URL` remains a blocker for local warehouse comparison.
- No credentials, database URLs, or password-shaped errors are printed by the new Markdown output tests.

## Strategy Test Result

The full unit suite still includes strategy verification. No strategy generation, ranking, or execution-playbook logic changed in this checkpoint.

## UI / Browser Verification

No browser UI changed. Production build verification passed.

## Production Deployment Verification

- Pushed `main` to GitHub with implementation commit `7c29e9b`.
- Pushed tag `phase-1-sync-pull-safety-report-prod`.
- Manual Vercel production deployment for `7c29e9b` did not start:
  - command: `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
  - result: `Your Team exceeded our fair use limits and has been blocked.`
  - Vercel help URL: `http://vercel.link/fair-use`
- Production alias inspection still points to the older deployment:
  - alias: `https://pot-puce-seven.vercel.app`
  - deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - deployment URL: `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
  - created: `Fri Jun 12 2026 22:58:02 GMT+0800`
- The connected Vercel production deployment has not been updated to `7c29e9b` because of the account/team fair-use block.

## Known Risks

- `sync pull` still cannot compare against real remote/local warehouses until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.
- Vercel deployment may remain externally blocked by the current team/account fair-use state.

## Next Checkpoint

Continue Phase 1 by improving warehouse readiness evidence or by deploying once the Vercel fair-use block is resolved.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-sync-pull-safety-report-prod`
