# Checkpoint: Phase 2 Backtest Replay CSV CLI

- checkpoint name: phase-2-backtest-replay-csv-cli
- phase: Phase 2 - Strategy And Backtest Engine
- created at: 2026-06-22T07:31:36+08:00
- implementation commit: f2cc0e1
- git tag: phase-2-backtest-replay-csv-cli

## Objective

Expose the existing backtest replay CSV renderer through the top-level CLI so `npm run cli -- backtest --format csv` has parity with the `/api/backtest?format=csv` export and the Markdown/JSON CLI replay controls.

## Completed Work

- Wired CLI `backtest --format csv` to `backtestReplayCsv`.
- Kept the existing bounded replay controls for capital, scan size, ROI, liquidity, and max trade limits.
- Updated CLI usage and format guidance to list backtest replays as CSV-capable.
- Added CLI regression coverage for CSV output, including the research-only boundary and credential-safety assertions.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-2-backtest-replay-csv-cli.md`

## Database Migrations

- None.

## Commands Run

```powershell
npm.cmd test -- --run tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --include-unit-tests --format json
npm.cmd --silent run cli -- phase verify --local-only --format json
git diff --check
git diff --unified=0 -- src\cli\index.ts tests\unit\cli.test.ts | Select-String -Pattern '^[+][^+].*(AKIA|AIza|sk-|xox[baprs]-|ghp_|github_pat_|DATABASE_URL\s*=|postgres://[^\s\"'']+|password\s*[:=]|token\s*[:=]|secret\s*[:=])'
git ls-files .env .env.local .env.* .vercel/project.json
git check-ignore -v .env.local .env .env.*
```

## Verification Result

- Targeted CLI tests passed: 1 file, 44 tests.
- Typecheck passed.
- Lint passed with zero warnings.
- Full unit suite passed: 33 files, 376 tests.
- Production build passed.
- Phase verifier local mode with unit evidence exited 0.
- Phase verifier local mode without unit evidence reported `pass=24`, `warning=2`, `blocked=1`.
- Checkpoint docs coverage reported no missing docs before this new tag was created.
- Diff check passed; only existing LF-to-CRLF Git warnings were emitted.
- Sensitive diff scan was clean.
- `.env` and `.env.local` are ignored; tracked env files remain limited to `.env.example`.

## CSV Surface Result

`npm run cli -- backtest --capital-ex 750 --scan-top 30 --min-roi 0.03 --format csv` now emits:

- replay parameter columns, including capital, scan top, ROI, liquidity, and max trade controls
- summary rows
- by-type rows
- failure-reason rows
- trade rows
- the manual research boundary: it does not execute trades, clicks, orders, or game input

## Known Risks

- This checkpoint improves CLI/export parity only; it does not change ranking math, strategy generation, Postgres, cron, or live Vercel status.
- Vercel project `pot` remains `live=false`; the latest observed production deployment is still tied to old commit `07a563b`.
- Direct Vercel deployment was intentionally not run.

## Next Checkpoint

- Continue report/API parity or browser-level verification, then push through Git and re-check whether the connected Vercel project receives a new deployment.
