# Phase 1 Data Refresh Mode CLI

Date: 2026-06-26
Phase: Phase 1
Git tag: `phase-1-data-refresh-mode-cli`
Commit: this checkpoint commit

## Objective

Expose the Phase 1 manual refresh run mode from `goal.md` through the local CLI so operators can run `npm run cli -- data refresh --mode manual` explicitly while keeping the existing cron refresh mode path available.

## Completed Work

- Added `--mode manual|cron` support to `data refresh`.
- Preserved legacy `--cron` compatibility by mapping it to the same cron persist mode.
- Rejected invalid, missing, and conflicting refresh modes before running the expensive source refresh.
- Included `persistMode` in data refresh JSON reports.
- Included `persist_mode` in data refresh CSV reports.
- Included `persist mode` in dry-run and non-dry-run Markdown output.
- Updated CLI usage text for dry-run and Postgres persistence examples.
- Added CLI regression coverage for manual mode, cron mode, legacy `--cron`, invalid modes, Markdown, JSON, and CSV evidence.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-1-data-refresh-mode-cli.md`

## Verification

- Focused data refresh CLI tests passed: `9 passed | 76 skipped`.
- Typecheck passed: `npm.cmd run typecheck`.
- Lint passed: `npm.cmd run lint`.
- Full test suite passed: `39 files`, `528 tests`.
- Production build passed: `npm.cmd run build`.
- `git diff --check` passed with line-ending warnings only.
- Changed-diff sensitive value scan found no likely secrets.
- Local Phase 1 verifier command exited `0`; captured JSON reported:
  - `ok: false`
  - `pass: 25`
  - `warning: 1`
  - `blocked: 2`

## Known Blockers

- `local_sync_audit` remains blocked because `POT_LOCAL_DATABASE_URL` is not configured for the local warehouse.
- The local runtime check still warns because Docker CLI is unavailable in this environment.
- The verifier's bounded Phase 1 unit suite reported `exit code: unavailable`, likely from its shorter internal timeout; the full standalone `npm.cmd test` run passed separately.
- Vercel deployment recovery remains intentionally deferred per the local-first instruction.

## Strategy Test Result

- Not a strategy math change.
- This improves ingestion run provenance so manual and cron refresh evidence can be distinguished before Postgres persistence.

## Next Checkpoint

- Pause development after pushing this checkpoint, per user instruction.
- When development resumes, use the explorer recommendation to consider Phase 4 quant backtest observed-horizon evidence as a separate increment.
