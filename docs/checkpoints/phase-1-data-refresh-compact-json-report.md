# Phase 1 Checkpoint: Data Refresh Compact JSON Report

## Phase

Phase 1 - Postgres Data Foundation

## Objective

Make non-dry-run `data refresh --format json` return a compact audit report instead of the full market state so local CLI output remains parseable, credential-safe, and suitable for automation.

## Completed Work

- Added a CLI-layer refresh report wrapper for non-dry-run `data refresh`.
- Replaced full `state` JSON output with compact audit counts, snapshot hash, cache/write flags, persistence status, action items, and next commands.
- Kept dry-run JSON behavior and Phase 1 verifier internals on the existing dry-run summary shape.
- Added data-refresh-specific retry commands to skipped persistence guidance.
- Added a CLI regression test that parses compact data refresh JSON and verifies the full market state is not embedded.
- Added per-test CLI timeout control for live refresh CLI tests that can exceed 30 seconds under source latency.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-1-data-refresh-compact-json-report.md`

## Database Migrations

None.

This checkpoint changes CLI reporting only. It does not alter migration SQL, apply migrations, start Docker, write Postgres rows, run Vercel commands, or push git commits.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd --silent run cli -- data refresh --persist-postgres --format json
git diff --check
npm.cmd run lint
npm.cmd --silent test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --refresh-cache --include-unit-tests --format json
```

## Verification Result

- Focused CLI tests passed:
  - 1 file
  - 37 tests
- TypeScript passed:
  - `next typegen`
  - `tsc --noEmit`
- Lint passed:
  - `eslint . --max-warnings=0`
- Full unit suite passed:
  - 30 files
  - 318 tests
- Production build passed:
  - Next.js compiled successfully
  - route generation completed
- `git diff --check` passed with only Git line-ending warnings for touched text files.

Compact data refresh JSON:

- command: `npm.cmd --silent run cli -- data refresh --persist-postgres --format json`
- exit code: 0
- output length was 2426 characters in the spot check
- `dryRun` was `false`
- `localCacheWritten` was `true`
- `postgresWritten` was `false`
- `persistRequested` was `true`
- `persistTarget` was `remote`
- full `state` field was absent
- `audit.marketSnapshots` was 1134
- `audit.exchangePairs` was 3376
- `persistResult.reason` was `DATABASE_URL is not configured.`
- output included `npm run cli -- data refresh --persist-postgres --format markdown`
- output did not include `postgres://` or `password`

Local-only verifier:

- command: `npm.cmd --silent run cli -- phase verify --local-only --refresh-cache --include-unit-tests --format json`
- scope: `local`
- ok: `false`
- passed: 16
- warnings: 1
- blocked: 1
- remaining warning: `local_runtime_readiness`
- remaining blocker: `local_sync_audit`
- blocker cause: `POT_LOCAL_DATABASE_URL` is not configured
- runtime warning cause: Docker CLI is not available on `PATH`

## UI / Browser Verification

Not run.

This checkpoint only changes CLI reporting and tests. It does not change runtime UI, routes, components, CSS, or browser behavior.

## Data Verification

- No `.env.local` content was inspected.
- No Docker command was run.
- No local Postgres container was started.
- No Postgres write was attempted.
- No migration was applied.
- No Vercel command was run.
- No git push was run.
- `data refresh --persist-postgres --format json` wrote the normal local file cache, then skipped Postgres persistence because `DATABASE_URL` was not configured.
- Phase verifier refreshes updated ignored local cache state only.

## Strategy Test Result

No strategy algorithm changed.

This checkpoint does not change route generation, ROI math, playbooks, scanner ranking, quant signal scoring, or backtest logic.

## Production Deployment Verification

Not run.

The current user instruction is to keep working locally and defer Vercel reconnection.

## Known Risks

- This checkpoint intentionally changes non-dry-run `data refresh --format json` from full market state output to a compact report.
- Full raw market data remains available through the local cache and audit/report commands, but not embedded directly in this CLI JSON response.
- Docker is still not installed or not on `PATH` in this environment, so local compose validation and local Postgres startup remain externally blocked here.
- The local-only verifier still cannot pass until `POT_LOCAL_DATABASE_URL` is configured and the local warehouse is migrated.
- Full production verification was not run because Vercel and production checks are deferred.

## Next Checkpoint

Continue local Phase 1 hardening that does not require Docker, credentials, production deployment, or Vercel access. When Docker and local database credentials are available, run local preflight, migrate the local warehouse, persist a local refresh or backfill, and rerun `phase verify --local-only --refresh-cache --include-unit-tests`.

## Commit Hash

`e2907a3624d5e84b22425571576fc6b4bdf68b76`

## Git Tag

`phase-1-data-refresh-compact-json-report`
