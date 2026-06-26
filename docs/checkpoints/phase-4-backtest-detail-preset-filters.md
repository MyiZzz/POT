# Phase 4 Backtest Detail Preset Filters

- checkpoint name: phase-4-backtest-detail-preset-filters
- phase: Phase 4 - Long-Term Quant Signals
- objective: Preserve quant preset filter provenance in persisted backtest detail reports.
- commit hash: 1b782066a7e42200db39e15f91ba3f4d0a289075
- git tag: phase-4-backtest-detail-preset-filters

## Completed Work

- Added `preset` input support to persisted backtest detail API and CLI report filters.
- Reused the quant filter preset parser so presets resolve to existing family and label filters.
- Kept database detail queries scoped to family, label, and category fields; preset is report-layer provenance only.
- Added `filter_preset` to persisted backtest detail CSV output.
- Added preset filter lines to persisted backtest detail Markdown output.
- Included preset values in persisted backtest history parameter summaries.
- Added CLI, API, and report regression coverage for preset-derived detail filters.

## Changed Files

- `src/app/api/backtest/history/route.ts`
- `src/cli/index.ts`
- `src/lib/reports/backtestHistory.ts`
- `src/lib/reports/csv.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/backtestApi.test.ts`
- `tests/unit/backtestReports.test.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-4-backtest-detail-preset-filters.md`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/backtestReports.test.ts tests/unit/backtestApi.test.ts tests/unit/cli.test.ts -t "persisted backtest|backtest history|report backtests|quant replay parameters"
npm.cmd run typecheck
npm.cmd --silent run cli -- report backtests --run-id quant-backtest:xyz789 --include-trades --preset season-demand --trade-limit 4 --format markdown
npm.cmd --silent run cli -- report backtests --run-id quant-backtest:xyz789 --include-trades --preset season-demand --trade-limit 4 --format csv
npm.cmd run lint
npm.cmd run build
npm.cmd test
npm.cmd --silent run cli -- phase verify --local-only --format markdown
git diff --check
git diff -U0 -- src/app/api/backtest/history/route.ts src/cli/index.ts src/lib/db/researchStore.ts src/lib/reports/backtestHistory.ts src/lib/reports/csv.ts src/lib/reports/markdown.ts tests/unit/backtestApi.test.ts tests/unit/backtestReports.test.ts tests/unit/cli.test.ts | Select-String -Pattern 'postgres://|postgresql://|DATABASE_URL|POT_LOCAL_DATABASE_URL|VERCEL_TOKEN|CRON_SECRET|POE2ARB_REFRESH_SECRET|BEGIN RSA|BEGIN OPENSSH|sk-[A-Za-z0-9]|ghp_[A-Za-z0-9]|xox[baprs]-' -CaseSensitive
```

## Verification Result

- Focused persisted backtest report/API/CLI tests: 3 files passed, 22 tests passed.
- Manual CLI Markdown smoke showed `season-demand` resolving to `season_phase` and `accumulate_candidate`, with `preset filter: season-demand`.
- Manual CLI CSV smoke showed `filter_family,filter_label,filter_preset,filter_category` and `season-demand` provenance.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 39 files passed, 525 tests passed.
- Production build: passed.
- Local-only Phase 1 verifier: exited 0 with `passed=26`, `warnings=1`, `blocked=1`.
- Diff whitespace check: passed; Git only reported CRLF conversion warnings.
- Sensitive-pattern scan found no credential values; it only matched an added test assertion that output must not contain `postgres://`.

## Strategy Test Result

- Not a short-term strategy math change.
- Persisted quant backtest detail reports can now be filtered and exported through preset-derived family and label filters while preserving preset provenance.

## UI/Browser Verification

- Not required for this API/CLI/report parity change.

## Known Risks

- Presets are meaningful for quant backtest detail reports; regular backtest runs may have no matching quant family or label payload fields.
- Unknown presets remain ignored by the shared parser instead of rejected; this preserves existing quant preset behavior.
- Local-only verifier still warns that Docker/Compose is unavailable in this shell.
- Local-only verifier still blocks local warehouse sync because `POT_LOCAL_DATABASE_URL` is not configured.
- Vercel deployment work remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first parity work; likely next candidate is preserving preset parameters in backtest page artifact links or another bounded report/API consistency gap.
