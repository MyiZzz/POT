# Phase 4 Backtest History Quant Parameters

- checkpoint name: phase-4-backtest-history-quant-parameters
- phase: Phase 4 - Long-Term Quant Signals
- objective: Include quant replay parameter provenance in persisted backtest run-history Markdown and CSV reports.
- commit hash: 7eee08fa07cc10e5f2ef549ae72f89c2028f236a
- git tag: phase-4-backtest-history-quant-parameters

## Completed Work

- Extended persisted backtest run parameter summaries to include quant replay context: `category`, `family`, `label`, `top`, `horizonHours`, and `maxWindows`.
- Reused the same parameter summary for Markdown and CSV run-history exports.
- Added a `parameters` column to persisted backtest run-history CSV output.
- Added regression coverage proving quant backtest history Markdown and CSV expose the replay parameters.

## Changed Files

- `src/lib/reports/markdown.ts`
- `src/lib/reports/csv.ts`
- `tests/unit/backtestReports.test.ts`
- `docs/checkpoints/phase-4-backtest-history-quant-parameters.md`

## Database Migrations

- None. The change reads existing `BacktestRunSummary.parameters` values.

## Commands Run

```bash
npm.cmd test -- tests/unit/backtestReports.test.ts
npm.cmd run typecheck
npm.cmd test -- tests/unit/backtestReports.test.ts tests/unit/backtestApi.test.ts tests/unit/cli.test.ts
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --format markdown
git diff --check
Select-String -Path 'src\lib\reports\markdown.ts','src\lib\reports\csv.ts','tests\unit\backtestReports.test.ts' -Pattern 'postgres://|postgresql://|DATABASE_URL|POT_LOCAL_DATABASE_URL|VERCEL_TOKEN|CRON_SECRET|POE2ARB_REFRESH_SECRET|BEGIN RSA|BEGIN OPENSSH|sk-[A-Za-z0-9]|ghp_[A-Za-z0-9]|xox[baprs]-' -CaseSensitive
```

## Verification Result

- Focused backtest report test: 1 file passed, 7 tests passed.
- Typecheck: passed.
- Affected report/API/CLI tests: 3 files passed, 94 tests passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 516 tests passed.
- Production build: passed.
- Local-only Phase 1 verifier: exited 0 with `passed=26`, `warnings=1`, `blocked=1`.
- Diff whitespace check: passed; Git only reported existing CRLF conversion warnings.
- Sensitive-pattern scan only matched the existing test assertion string `DATABASE_URL is not configured.`; no secret values were present.

## Strategy Test Result

- Not a short-term strategy math change.
- Persisted quant backtest run-history exports now carry the replay context needed to interpret stored signal replay evidence.

## UI/Browser Verification

- Not required for this report export change.

## Known Risks

- CSV consumers that expect the previous backtest history column count must accept the appended `parameters` column.
- Local-only verifier still warns that Docker/Compose is unavailable in this shell.
- Local-only verifier still blocks local warehouse sync because `POT_LOCAL_DATABASE_URL` is not configured.
- Vercel deployment work remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; likely candidates are remaining report/detail consistency checks or UI handoff gaps that do not require external credentials.
