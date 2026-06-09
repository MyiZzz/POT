# Checkpoint: phase-4-quant-csv-metrics

## Phase

Phase 4: Quant Signals and Research Labels

## Objective

Keep quant signal CSV exports useful for research and audit workflows by preserving the fields needed to trace a signal back to its asset and explainable metrics.

## Completed Work

- Added `asset_key` to quant signal CSV output so exported rows can be joined back to market detail and strategy references.
- Added `generated_at` to quant signal CSV output so exported rows carry the signal run timestamp.
- Added a JSON `metrics` column to quant signal CSV output so family-specific metrics, including Season Phase `demandDriver`, are not lost outside JSON/API responses.
- Extended the quant signal report unit test to require `asset_key`, `metrics`, and `demandDriver` in CSV output.

## Changed Files

- `src/lib/reports/quantCsv.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

No new migration. This checkpoint changes report/export serialization only.

## Commands Run

```bash
npm.cmd test -- tests/unit/quantSignals.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd --silent run cli -- quant scan --top 10 --format csv
npm.cmd --silent run cli -- data audit --remote --local --format json
git diff --check
git diff -U0 | Select-String -Pattern 'DATABASE_URL|POT_LOCAL_DATABASE_URL|CRON_SECRET|VERCEL|TOKEN|SECRET|PASSWORD|PRIVATE KEY|BEGIN RSA|BEGIN OPENSSH' -CaseSensitive
npm.cmd run build
```

## Verification Result

- Target quant signal test passed: 1 file, 10 tests.
- Full test suite passed: 8 files, 63 tests.
- Typecheck passed.
- Lint passed with `--max-warnings=0`.
- Production build passed with all current app and API routes generated.
- `git diff --check` passed.
- Changed-diff credential scan found no credential-shaped values.

## CLI / Report Verification

- `quant scan --top 10 --format csv` printed the new header: `id,asset_key,asset_name,category,family,label,score,confidence,horizon,generated_at,metrics,reasons`.
- The CSV output preserved family metrics as escaped JSON.
- The Season Phase row preserved `demandDriver` in `metrics`, for example `high_end_unique` on the current cache representative.

## Data Verification

- `data audit --remote --local --format json` reported local cache counts: 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7519 item history rows, 7519 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T08:00:00.000Z`.
- Source statuses remained `poe2scout: ok`, `poe_ninja: degraded`, `poe2db: ok`.
- Remote and local warehouse comparisons remain `not_configured` because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## Strategy Test Result

No strategy algorithm changed in this checkpoint. Existing full test suite and build still passed.

## UI / Browser Verification

No UI files changed. `npm.cmd run build` verified all app routes still compile and generate.

## Known Risks

- CSV metrics are serialized as JSON in a single cell; downstream spreadsheet tools must preserve CSV quoting.
- Live cloud Postgres verification remains blocked until `DATABASE_URL` is configured.
- `poe.ninja` remains degraded with current public endpoint behavior; POE2Scout remains the primary source.

## Next Checkpoint

Continue improving report and CLI export traceability where it helps research workflows, or return to Phase 1 cloud Postgres validation once credentials are available.

## Commit Hash

`0a98eff296c695d0a906fe408ba9ae1c669c027c`

## Git Tag

`phase-4-quant-csv-metrics`
