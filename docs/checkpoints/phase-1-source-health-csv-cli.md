# Checkpoint: phase-1-source-health-csv-cli

## Phase

Phase 1: source health and ingestion readiness reporting.

## Objective

Expose source health CSV from the CLI so operators can export the same source status report from local automation, incidents, or spreadsheet workflows without calling the web API.

## Completed Work

- Added `--format csv` support to `npm run cli -- sources validate`.
- Reused the existing `sourceHealthCsv()` formatter so CLI and API exports share the same column contract.
- Updated CLI usage text and README documentation for source health CSV output.
- Added CLI usage coverage to keep documented formats aligned with the command surface.

## Changed Files

- `README.md`
- `docs/checkpoints/phase-1-source-health-csv-cli.md`
- `src/cli/index.ts`
- `tests/unit/cli.test.ts`

## Database Migrations

None.

This checkpoint only changes a read-only CLI report surface and documentation.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/cli.test.ts tests/unit/sourcesApi.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- sources validate --format csv
```

## Verification Result

- Targeted CLI and source API tests passed: 2 files, 7 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 19 files, 196 tests.
- Production build passed and generated the expected app/API route graph.
- `sources validate --format csv` returned live source health rows with ok/degraded/disabled statuses.

## Data Verification

- `sources validate --format csv` should print the `source_id,status,last_checked_at,freshness_minutes,sample_item_count,error_message` header.
- The command must not expose database URLs or credential material.

## Strategy Test Result

Not a strategy-ranking change. Existing strategy tests must pass as part of the full suite.

## UI / Browser Verification

No browser UI changed. `npm.cmd --silent run build` verifies the app and route graph compiles.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- Live source validation depends on public source availability; degraded source rows should still be exported as CSV.
- Phase 1 remains blocked on `DATABASE_URL`, remote sync, and local sync.

## Next Checkpoint

Deploy this CLI/report documentation update, then run production smoke and Phase verifier against the connected Vercel deployment.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-source-health-csv-cli-prod`
