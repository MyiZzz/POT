# Checkpoint: phase-1-ingestion-status-report

## Phase

Phase 1: Postgres data foundation and full market ingestion.

## Objective

Expose ingestion readiness as an ops-safe Markdown report through both the Web API and CLI, so cache freshness, cron readiness, warehouse sync, and action items are reviewable without inspecting raw JSON.

## Completed Work

- Added a shared `ingestionStatusMarkdown` renderer for public ingestion status.
- Added `/api/ingestion?format=markdown` with `text/markdown` and attachment headers.
- Added `npm run cli -- ingestion status --format markdown|json`.
- Documented the new CLI entry in the README quick start and CLI reference.
- Kept the report bounded to the public status object so database URLs, passwords, and secret values are not exposed.
- Included cache freshness, latest cache audit counts, source statuses, cron readiness, remote/local warehouse summaries, remote/local sync summaries, and deduplicated action items.
- Stabilized quant API route tests by forcing local file storage during those tests instead of allowing environment Blob settings to trigger remote cache reads.

## Changed Files

- `docs/checkpoints/phase-1-ingestion-status-report.md`
- `README.md`
- `src/app/api/ingestion/route.ts`
- `src/cli/index.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/cli.test.ts`
- `tests/unit/ingestionApi.test.ts`
- `tests/unit/ingestionStatus.test.ts`
- `tests/unit/quantSignals.test.ts`

## Runtime Data Updated

No runtime market data was intentionally changed by this checkpoint.

## Database Migrations

None.

This checkpoint only reports existing ingestion, cache, cron, and warehouse readiness state.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/ingestionStatus.test.ts tests/unit/ingestionApi.test.ts tests/unit/cli.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test -- tests/unit/quantSignals.test.ts
npm.cmd --silent test
npm.cmd --silent run build
git diff --check
npm.cmd --silent run cli -- ingestion status --format markdown
```

## Verification Result

- Targeted ingestion/API/CLI tests passed: 3 files, 10 tests.
- Quant signal tests passed after storage isolation: 1 file, 21 tests.
- Full unit suite passed: 17 files, 171 tests.
- Typecheck passed.
- Lint passed.
- Production build passed and generated `/api/ingestion`.
- `git diff --check` passed.
- CLI smoke returned `EXIT_CODE=0` and rendered `# Ingestion Status`, cache freshness, cron readiness, warehouse summaries, sync summaries, and action items.

## Strategy Test Result

Existing strategy, benchmark, backtest, dashboard, database, refresh, source, and quant tests passed as part of the full suite. This checkpoint does not change strategy ranking or route math.

## UI / Browser Verification

No browser UI changed. The API report surface is covered by unit tests for `/api/ingestion?format=markdown` and by the local CLI smoke command.

## Known Risks

- The report reflects current public ingestion status only; it does not resolve missing `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, or Vercel hourly cron plan requirements.
- Production cache freshness still depends on the protected refresh path and configured persistence/storage.
- Markdown output is an ops report, not an authenticated data export.

## Next Checkpoint

Continue Phase 1 by reducing the production cache freshness blocker, or wire the ingestion status report into deployment smoke output once production database credentials are available.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-ingestion-status-report-prod`
