# Phase 1 History Backfill Window Bounds

Date: 2026-06-25
Phase: Phase 1
Git tag: `phase-1-history-backfill-window-bounds`
Code commit: `b505a7edb39ad0e30867d14dc2dc6b7697a52dfc`

## Objective

Keep `data backfill --max-hours` from bypassing the existing Phase 1 safety window and amplifying accidental Postgres writes across an excessive number of reconstructed hourly states.

## Completed Work

- Added `historyBackfillMaxHours` for shared backfill window parsing.
- Preserved the existing default `744` hour safety window.
- Preserved the existing minimum of `1` hour and fractional floor behavior.
- Clamped oversized values back to `744` hours.
- Kept invalid numeric values on the existing default fallback.
- Added unit coverage for default, invalid, zero, fractional, and oversized values.
- Added a regression case proving an oversized `maxHours` value cannot allow a 745-hour backfill through the safety check.
- Used parallel read-only agents to confirm this was the smallest useful Phase 1 cut and to re-check Vercel blockers.

## Changed Files

- `src/lib/db/historyBackfill.ts`
- `tests/unit/db.test.ts`

## Database Migrations

- None

## Commands Run

- `npm.cmd test -- tests/unit/db.test.ts -t "bounds history backfill max hour limits"`
- `npm.cmd test -- tests/unit/db.test.ts`
- `npm.cmd test`
- `npm.cmd run lint`
- `npm.cmd run typecheck`
- `npm.cmd run build`
- `git diff --check`
- Changed-diff sensitive value scan for the changed files.
- `gh run list --limit 8`
- `gh run view 28133027624 --log-failed`
- `gh secret list`
- `gh variable list`
- Vercel project inspection through the Vercel connector.

## Verification Result

- Focused history backfill bounds test passed: 1 test.
- Focused database test file passed: 47 tests.
- Full test suite passed: 35 files, 440 tests.
- Lint passed.
- Typecheck passed.
- Production build passed.
- `git diff --check` passed.
- Changed-diff sensitive value scan found no real secrets.
- Latest Vercel GitHub Actions deployment still did not start because `VERCEL_TOKEN` is missing from repository secrets.
- Refresh Market Cache still fails with Vercel HTTP 402 `DEPLOYMENT_DISABLED`.

## Strategy Test Result

- Not a strategy math change.
- This protects the Phase 1 history backfill and Postgres persistence workflow used to reconstruct hourly asset snapshots from cached source history.

## UI/Browser Verification

- Browser verification not run; this is a CLI/database backfill boundary change covered by unit tests and production build.

## Known Risks

- The `744` hour cap matches the existing default one-month preview window. Raise it only with an explicit operator-reviewed backfill plan.
- Production deployment remains blocked by missing GitHub secret `VERCEL_TOKEN`; Vercel deployment will not start until that external secret exists.
- Vercel project metadata still reports `live: false`; the latest production deployment is older than this checkpoint.
- The refresh workflow remains blocked by Vercel HTTP 402 `DEPLOYMENT_DISABLED`, which is external project/account state.

## Next Checkpoint

- Continue Phase 1 sync-pull and warehouse-read safety hardening while Vercel account and GitHub secret blockers remain external, or resume deployment recovery after `VERCEL_TOKEN` and Vercel project live state are fixed.
