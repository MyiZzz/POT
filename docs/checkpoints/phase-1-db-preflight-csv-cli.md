# Checkpoint: Phase 1 Database Preflight CSV CLI

- checkpoint name: phase-1-db-preflight-csv-cli
- phase: Phase 1 - Data Foundation And Local/Remote Sync
- created at: 2026-06-22T11:30:00+08:00
- implementation commit: same checkpoint commit
- git tag: phase-1-db-preflight-csv-cli

## Objective

Make the database write preflight easier to review before enabling local or remote Postgres writes by adding spreadsheet-safe CSV output for `npm run cli -- db preflight`.

## Completed Work

- Added `db preflight --format csv` output for status, env var, configured/connected state, migration counts, local runtime checks, action items, next commands, and notes.
- Reused the existing CSV redaction and research-only manual boundary used by database status and data audit handoffs.
- Updated CLI usage and format guidance to list database preflight as CSV-capable.
- Documented the CSV preflight handoff in deployment persistence guidance.
- Added CLI unit coverage for local preflight CSV output in the current unconfigured local warehouse environment.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`
- `docs/deployment.md`
- `docs/checkpoints/phase-1-db-preflight-csv-cli.md`

## Database Migrations

- None.
- No Postgres writes were performed.
- Docker/Compose was not started.

## Commands Run

```powershell
npm.cmd --silent run cli -- db preflight --local --format csv
npm.cmd test -- --run tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --include-unit-tests --format json
```

## Verification Result

- `db preflight --local --format csv` exited 0 and emitted CSV rows instead of Markdown.
- Focused CLI test suite passed: 1 file, 53 tests.
- Typecheck passed.
- Lint passed with zero warnings.
- Full unit suite passed: 33 files, 388 tests.
- Production build passed.
- Local Phase 1 verifier exited 0 and reported `pass=25`, `warning=1`, `blocked=1`.
- The remaining verifier warning is local Docker/Compose availability.
- The remaining verifier block is local warehouse sync because `POT_LOCAL_DATABASE_URL` is not configured.

## CSV Surface Result

`npm run cli -- db preflight --local --format csv` now emits rows grouped by:

- `preflight_status`
- `preflight_metric`
- `local_runtime`
- `action_item`
- `command`
- `note`

Each row includes:

- target and section,
- metric name and value,
- status where applicable,
- local runtime command evidence,
- operational recovery guidance,
- next commands,
- manual research boundary.

## Deployment Status

- Commit push triggers the GitHub Actions `Deploy to Vercel` workflow.
- The latest deployment workflow currently fails before deployment because repository secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` are missing.
- Vercel project `pot` remains `live=false` until deployment credentials or local CLI connectivity are restored.

## Known Risks

- This checkpoint is an operational evidence export improvement only; it does not configure `DATABASE_URL` or `POT_LOCAL_DATABASE_URL`.
- CSV rows intentionally flatten preflight and local runtime evidence into row/value form.
- Successful production deployment still requires the missing Vercel repository secrets or a working authenticated Vercel CLI path.

## Next Checkpoint

- Continue Phase 1 CLI/report parity work, or restore Vercel deployment credentials so pushed commits can produce current production deployments.
