# Checkpoint: phase-4-quant-backtest-label-report

## Phase

Phase 4: Long-Term Quant Signals

## Objective

Expose quant backtest performance by signal label so Watch, Accumulate Candidate, Avoid / Distribution Risk, and Experimental buckets can be reviewed separately.

## Completed Work

- Added a `## By Label` section to quant backtest Markdown reports.
- Included count, win rate, average return, false-positive proxy, and liquidity impact for each signal label bucket.
- Added unit coverage proving the Markdown report contains the label-level section and key label rows.
- Verified the CLI Markdown path emits the new label-level performance table.

## Changed Files

- `src/lib/reports/markdown.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

None. This checkpoint only changes quant backtest report output and tests.

## Commands Run

```bash
npm.cmd test -- tests/unit/quantSignals.test.ts
npm.cmd --silent run cli -- quant backtest --format markdown
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd --silent run cli -- phase verify --include-unit-tests --format json
npm.cmd run build
git diff --check
git diff -- src/lib/reports/markdown.ts tests/unit/quantSignals.test.ts | Select-String -Pattern 'postgres://[^\s]|POSTGRES://[^\s]|eyJ[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9]{20,}|BEGIN .*PRIVATE KEY|VERCEL_TOKEN=' -CaseSensitive
```

## Verification Result

- Targeted quant tests passed: 1 file and 11 tests.
- CLI `quant backtest --format markdown` emitted `## By Label` with rows for Watch, Accumulate Candidate, Avoid / Distribution Risk, and Experimental.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `eslint . --max-warnings=0`.
- Full test suite passed: 10 files and 104 tests.
- Phase 1 verifier remained at 9 pass, 0 warning, and 3 blocked.
- Production build passed and generated all current app and API routes.
- `git diff --check` passed with only Windows LF-to-CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values in the implementation diff.

## Data Verification

- Not a database-ingestion change.
- Phase 1 verifier still confirms source validation, dry-run ingestion, migration dry-runs, row count audit, latest snapshot audit, raw sample audit, degraded-source handling, and idempotent upsert unit evidence.
- Remote warehouse sync remains blocked because `DATABASE_URL` is not configured.
- Local warehouse sync remains blocked because `POT_LOCAL_DATABASE_URL` is not configured.
- Protected hourly cron readiness remains blocked by missing production database configuration and the Vercel hourly cron plan requirement.

## Strategy Test Result

Not a short-term strategy change. Existing strategy tests remained covered by the full suite.

## Quant Test Result

- Quant backtest Markdown now exposes label-bucket performance in addition to by-family and by-category performance.
- The CLI report showed Watch, Accumulate Candidate, Avoid / Distribution Risk, and Experimental rows with count, win rate, average return, false-positive proxy, and liquidity impact.

## UI / Browser Verification

No UI change. `npm.cmd run build` verified the app and API route graph compiles.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- Quant backtests still use cache-derived history until Postgres quant signal persistence is configured.
- This checkpoint improves report observability; it does not change signal ranking or backtest execution math.
- Live connected warehouse checks remain unverified until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.
- Hourly Vercel Cron remains blocked by the current deployed cron schedule and plan capability.

## Next Checkpoint

Continue Phase 4 by adding deeper quant backtest drilldowns or by moving quant signal persistence forward after database credentials are available.

## Commit Hash

Recorded by the git commit and production tag for this checkpoint.

## Git Tag

`phase-4-quant-backtest-label-report-prod`
