# Phase 4 Quant Scan CLI Preset

- checkpoint name: phase-4-quant-scan-cli-preset
- phase: Phase 4 - Long-Term Quant Signals
- objective: Align CLI quant scans with the API and backtest preset filter behavior.
- commit hash: 6377476325fa3332fd0dafb4947d59079d378abd
- git tag: phase-4-quant-scan-cli-preset

## Completed Work

- Added `--preset` to the `npm run cli -- quant scan` usage entry.
- Reused the shared `parseQuantSignalFilters` parser for CLI quant scan filtering.
- Preserved current CLI `topArg` behavior while allowing presets to provide default family and label filters.
- Included selected presets in quant scan Markdown, CSV, and persistence export context.
- Added CLI regression coverage for preset-derived filters and explicit family/label overrides.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-4-quant-scan-cli-preset.md`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/cli.test.ts -t "quant scan|quant backtest|documents source health"
npm.cmd --silent run cli -- quant scan --preset season-demand --top 5 --format markdown
npm.cmd --silent run cli -- quant scan --preset cross-source-persistence --family season-phase --label accumulate --top 5 --format markdown
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --format markdown
git diff --check
git diff -U0 -- src/cli/index.ts tests/unit/cli.test.ts | Select-String -Pattern 'postgres://|postgresql://|DATABASE_URL|POT_LOCAL_DATABASE_URL|VERCEL_TOKEN|CRON_SECRET|POE2ARB_REFRESH_SECRET|BEGIN RSA|BEGIN OPENSSH|sk-[A-Za-z0-9]|ghp_[A-Za-z0-9]|xox[baprs]-' -CaseSensitive
```

## Verification Result

- Focused CLI quant scan/backtest tests: 1 file passed, 10 tests passed.
- Manual CLI preset scan smoke: `season-demand` produced `season_phase`, `Accumulate Candidate`, and `filter preset: season-demand`.
- Manual CLI override smoke: explicit `--family season-phase --label accumulate` over `cross-source-persistence` preserved override filters and `filter preset: cross-source-persistence`.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 39 files passed, 524 tests passed.
- Production build: passed.
- Local-only Phase 1 verifier: exited 0 with `passed=26`, `warnings=1`, `blocked=1`.
- Diff whitespace check: passed; Git only reported CRLF conversion warnings.
- Sensitive-pattern scan over the changed diff found no matches.

## Strategy Test Result

- Not a short-term strategy math change.
- Quant scan CLI preset filtering now matches the API and quant backtest preset behavior while recording preset provenance in exports.

## UI/Browser Verification

- Not required for this CLI-only parity change.

## Known Risks

- Unknown presets remain ignored by the shared parser instead of rejected; this preserves existing API/backtest behavior.
- Local-only verifier still warns that Docker/Compose is unavailable in this shell.
- Local-only verifier still blocks local warehouse sync because `POT_LOCAL_DATABASE_URL` is not configured.
- Vercel deployment work remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first parity work; likely next candidate is preset support for persisted backtest detail/report filters.
