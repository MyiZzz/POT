# Checkpoint: phase-4-quant-backtest-label-ui

## Phase

Phase 4: Long-Term Quant Signals

## Objective

Make quant signal label drilldowns visible from the `/backtest` page so each research label can be opened as a focused replay view.

## Completed Work

- Added `/backtest?label=...` parsing with the existing quant signal label parser.
- Passed the parsed label into the quant signal backtest report.
- Added label filter links to the Research labels table.
- Added a Clear link when a label filter is active.
- Surfaced the active label in the replay and recent-trades headings.

## Changed Files

- `src/app/backtest/page.tsx`

## Database Migrations

None. This checkpoint only changes backtest page routing and rendering.

## Commands Run

```bash
npm.cmd run typecheck
npm.cmd test -- tests/unit/quantSignals.test.ts
npm.cmd run lint
npm.cmd test
npm.cmd --silent run cli -- phase verify --include-unit-tests --format json
npm.cmd run build
node .\node_modules\next\dist\bin\next start -p 4173
curl.exe -fsSL --max-time 20 http://127.0.0.1:4173/backtest?label=watch
curl.exe -fsSL --max-time 20 http://127.0.0.1:4173/backtest?label=avoid_distribution_risk
git diff --check
git diff -- src/app/backtest/page.tsx | Select-String -Pattern <credential-shape-patterns> -CaseSensitive
```

## Verification Result

- Typecheck passed with `next typegen && tsc --noEmit`.
- Targeted quant tests passed: 1 file and 14 tests.
- Lint passed with `eslint . --max-warnings=0`.
- Full test suite passed: 10 files and 107 tests.
- Phase 1 verifier remained at 9 pass, 0 warning, and 3 blocked.
- Production build passed and generated the current app and API route graph.
- Local production smoke passed for `/backtest?label=watch` and `/backtest?label=avoid_distribution_risk`.
- `git diff --check` passed with only Windows LF-to-CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values in the implementation diff.

## UI / Browser Verification

- The local production smoke returned HTTP 200 for both label-filtered `/backtest` URLs.
- The `watch` page contained the active Watch context and label filter links.
- The `avoid_distribution_risk` page contained the active Avoid / Distribution Risk context and Clear link.
- Local smoke explicitly launched the Next process with Blob storage environment variables cleared, because `.env.local` contains Blob credentials and otherwise routes local reads through Vercel Blob.

## Data Verification

- Not a database-ingestion change.
- Phase 1 verifier still confirms source validation, dry-run ingestion, migration dry-runs, row count audit, latest snapshot audit, raw sample audit, degraded-source handling, and idempotent upsert unit evidence.
- Remote warehouse sync remains blocked because `DATABASE_URL` is not configured.
- Local warehouse sync remains blocked because `POT_LOCAL_DATABASE_URL` is not configured.
- Protected hourly cron readiness remains blocked by missing production database configuration and the Vercel hourly cron plan requirement.

## Quant Test Result

- Backtest page label filters use the same safe parser and aliases as `/api/quant/backtest?label=...`.
- Label-focused views keep the by-label table and recent evaluated trades aligned with the requested label.
- Invalid label handling remains parser-owned and falls back to the existing unfiltered behavior.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- Quant backtests still use cache-derived history until Postgres quant signal persistence is configured.
- Live connected warehouse checks remain unverified until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.
- Hourly Vercel Cron remains blocked by the current deployed cron schedule and plan capability.

## Next Checkpoint

Continue Phase 4 by persisting quant signal runs or by using the label-filtered views to add user-facing evidence notes.

## Commit Hash

Recorded by the git commit and production tag for this checkpoint.

## Git Tag

`phase-4-quant-backtest-label-ui-prod`
