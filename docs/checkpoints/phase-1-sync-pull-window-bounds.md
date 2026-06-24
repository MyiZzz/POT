# Phase 1 Sync Pull Window Bounds

Date: 2026-06-25
Phase: Phase 1
Git tag: `phase-1-sync-pull-window-bounds`
Code commit: `b164dcd3ce0b0bdeb5ea3c269cba548b112cf2ed`

## Objective

Keep explicit `sync pull --since/--until` and `pullMarketStateWithClient` windows from driving accidental oversized Postgres warehouse reads and local cache writes.

## Completed Work

- Added a shared `744` hour safety limit to explicit Postgres pull windows.
- Kept latest-only pull behavior unchanged when no `since` or `until` option is provided.
- Reused the existing hour math constant for latest-hour auxiliary reads.
- Added a regression test proving oversized explicit windows fail before any database query runs.
- Used parallel read-only agents to confirm the minimal implementation point and re-check Vercel blockers.
- Updated the current thread heartbeat automation to resume this goal after the 06:00 network outage.

## Changed Files

- `src/lib/db/postgresPull.ts`
- `tests/unit/db.test.ts`

## Database Migrations

- None

## Commands Run

- `npm.cmd test -- tests/unit/db.test.ts -t "bounds explicit Postgres pull windows"`
- `npm.cmd test -- tests/unit/db.test.ts`
- `npm.cmd test`
- `npm.cmd run lint`
- `npm.cmd run typecheck`
- `npm.cmd run build`
- `git diff --check`
- Changed-diff sensitive value scan for the changed files.

## Verification Result

- Focused sync pull window bounds test passed: 1 test.
- Focused database test file passed: 48 tests.
- Full test suite passed: 35 files, 441 tests.
- Lint passed.
- Typecheck passed.
- Production build passed.
- `git diff --check` passed.
- Changed-diff sensitive value scan found no real secrets.
- Latest Vercel GitHub Actions deployment still did not start because `VERCEL_TOKEN` is missing from repository secrets.
- Vercel project metadata still reports `live: false`; the latest production deployment is older than this checkpoint.
- Refresh Market Cache still fails with Vercel HTTP 402 `DEPLOYMENT_DISABLED`.

## Strategy Test Result

- Not a strategy math change.
- This protects Phase 1 local/remote market state sync from excessive explicit warehouse pull windows.

## UI/Browser Verification

- Browser verification not run; this is a CLI/database pull boundary change covered by unit tests and production build.

## Known Risks

- `--until` without `--since` defaults to the existing Unix-epoch start and will now be rejected as too broad; operators should pass a narrow `--since/--until` pair for historical pulls.
- The `744` hour cap matches the existing one-month safety window used elsewhere in Phase 1.
- Production deployment remains blocked by missing GitHub secret `VERCEL_TOKEN`; Vercel deployment will not start until that external secret exists.
- Vercel project metadata still reports `live: false`; the latest production deployment is older than this checkpoint.
- The refresh workflow remains blocked by Vercel HTTP 402 `DEPLOYMENT_DISABLED`, which is external project/account state.

## Next Checkpoint

- Continue Phase 1 sync-pull and warehouse-read hardening while Vercel account and GitHub secret blockers remain external, or resume deployment recovery after `VERCEL_TOKEN` and Vercel project live state are fixed.
