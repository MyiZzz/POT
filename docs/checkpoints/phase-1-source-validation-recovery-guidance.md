# Phase 1 Checkpoint: Source Validation Recovery Guidance

## Phase

Phase 1 - Postgres Data Foundation

## Objective

Make `sources validate --format markdown` more actionable by adding source status summary, recovery action items, and next commands while preserving the existing health table.

## Completed Work

- Added Summary, Action Items, and Next Commands sections to source health Markdown output.
- Kept the existing source health table at the top of the Markdown report.
- Added degraded, down, and disabled source-specific action item wording.
- Preserved JSON and CSV source validation output shapes.
- Added fixture-based unit coverage for source health Markdown recovery guidance.

## Changed Files

- `src/lib/reports/markdown.ts`
- `tests/unit/sourceReports.test.ts`
- `docs/checkpoints/phase-1-source-validation-recovery-guidance.md`

## Database Migrations

None.

This checkpoint changes Markdown reporting and tests only. It does not alter migration SQL, apply migrations, start Docker, write Postgres rows, run Vercel commands, or push git commits.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/sourceReports.test.ts
npm.cmd run typecheck
npm.cmd --silent run cli -- sources validate --format markdown
git diff --check
npm.cmd run lint
npm.cmd --silent test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --refresh-cache --include-unit-tests --format json
```

## Verification Result

- Focused source report test passed:
  - 1 file
  - 1 test
- TypeScript passed:
  - `next typegen`
  - `tsc --noEmit`
- Source validation Markdown spot-check passed:
  - output included `## Summary`
  - output included `## Action Items`
  - output included `## Next Commands`
  - output included `npm run cli -- sources validate --format markdown`
  - output included `npm run cli -- data refresh --dry-run --format markdown`
  - output included `npm run cli -- ingestion status --format markdown`
  - output did not include `postgres://` or `password`
- Lint passed:
  - `eslint . --max-warnings=0`
- Full unit suite passed:
  - 31 files
  - 319 tests
- Production build passed:
  - Next.js compiled successfully
  - route generation completed
- `git diff --check` passed with only Git line-ending warnings for touched text files.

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

This checkpoint only changes CLI/report Markdown and tests. It does not change runtime UI, routes, components, CSS, or browser behavior.

## Data Verification

- No `.env.local` content was inspected.
- No Docker command was run.
- No local Postgres container was started.
- No Postgres write was attempted.
- No migration was applied.
- No Vercel command was run.
- No git push was run.
- Phase verifier refreshes updated ignored local cache state only.

## Strategy Test Result

No strategy algorithm changed.

This checkpoint does not change route generation, ROI math, playbooks, scanner ranking, quant signal scoring, or backtest logic.

## Production Deployment Verification

Not run.

The current user instruction is to keep working locally and defer Vercel reconnection.

## Known Risks

- This checkpoint improves Markdown guidance only; JSON and CSV source validation outputs remain unchanged.
- Source validation still depends on live source availability when run from the CLI.
- Docker is still not installed or not on `PATH` in this environment, so local compose validation and local Postgres startup remain externally blocked here.
- The local-only verifier still cannot pass until `POT_LOCAL_DATABASE_URL` is configured and the local warehouse is migrated.
- Full production verification was not run because Vercel and production checks are deferred.

## Next Checkpoint

Continue local Phase 1 hardening that does not require Docker, credentials, production deployment, or Vercel access. When Docker and local database credentials are available, run local preflight, migrate the local warehouse, persist a local refresh or backfill, and rerun `phase verify --local-only --refresh-cache --include-unit-tests`.

## Commit Hash

`364c7091cf92886be5d5ca920318ffabca1085b3`

## Git Tag

`phase-1-source-validation-recovery-guidance`
