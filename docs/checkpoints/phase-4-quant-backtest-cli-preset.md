# Phase 4 Quant Backtest CLI Preset

- checkpoint name: phase-4-quant-backtest-cli-preset
- phase: Phase 4 - Long-Term Quant Signals
- objective: Align CLI quant backtests with the API preset filter behavior.
- commit hash: 5f55cb9435e847473c49f7e77511aefc566cd201
- git tag: phase-4-quant-backtest-cli-preset

## Completed Work

- Added `--preset` to `npm run cli -- quant backtest` usage.
- Reused the shared `parseQuantSignalFilters` parser so CLI preset handling matches `/api/quant/backtest`.
- Allowed presets to provide default quant backtest family and label filters while preserving explicit family or label overrides.
- Included the selected preset in quant backtest Markdown, CSV, and persistence export context.
- Added CLI regression coverage for preset-derived family, label, and filter provenance.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-4-quant-backtest-cli-preset.md`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/cli.test.ts -t "quant backtest|documents source health"
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --format markdown
git diff --check
git diff -U0 -- src/cli/index.ts tests/unit/cli.test.ts | Select-String -Pattern 'postgres://|postgresql://|DATABASE_URL|POT_LOCAL_DATABASE_URL|VERCEL_TOKEN|CRON_SECRET|POE2ARB_REFRESH_SECRET|BEGIN RSA|BEGIN OPENSSH|sk-[A-Za-z0-9]|ghp_[A-Za-z0-9]|xox[baprs]-' -CaseSensitive
```

## Verification Result

- Focused CLI quant backtest and usage tests: 1 file passed, 6 tests passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 39 files passed, 523 tests passed.
- Production build: passed.
- Local-only Phase 1 verifier: exited 0 with `passed=26`, `warnings=1`, `blocked=1`.
- Diff whitespace check: passed; Git only reported existing CRLF conversion warnings.
- Sensitive-pattern scan over the changed diff found no matches.

## Strategy Test Result

- Not a short-term strategy math change.
- Quant backtest CLI preset filtering now matches the API preset behavior and records preset provenance in portable exports.

## UI/Browser Verification

- Not required for this CLI-only quant backtest parity change.

## Known Risks

- `quant scan` still parses family and label directly; this checkpoint only aligns `quant backtest` with the API preset surface.
- Local-only verifier still warns that Docker/Compose is unavailable in this shell.
- Local-only verifier still blocks local warehouse sync because `POT_LOCAL_DATABASE_URL` is not configured.
- Vercel deployment work remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; likely candidates are quant page Markdown export links or market list language-switch filter preservation.
