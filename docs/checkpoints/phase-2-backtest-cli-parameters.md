# Checkpoint: phase-2-backtest-cli-parameters

## Phase

Phase 2: short-term strategy backtest CLI usability.

## Objective

Make the first-class `backtest` CLI command expose the same replay controls already accepted by the backtest engine, so local research runs can tune scan breadth, ROI threshold, liquidity threshold, and trade limits without editing code.

## Completed Work

- Added bounded replay parameter parsing for the `backtest` CLI command.
- Supported `--scan-top`, `--top`, `--min-roi`, `--min-liquidity`, `--max-trades`, and `--max-trades-per-type`.
- Preserved existing `--from`, `--to`, `--league`, and `--capital-ex` behavior.
- Passed the effective parameters into the existing `runBacktest` replay engine.
- Kept JSON output backwards-compatible by preserving existing top-level backtest fields.
- Added a `parameters` object to JSON output so CLI users can inspect the effective bounded inputs.
- Prepended Markdown output with a compact `Backtest Parameters` section.
- Moved the parameterized backtest Markdown wrapper into shared report code so CLI and `/api/backtest` use the same formatting.
- Updated CLI usage text so the new backtest controls are discoverable.
- Added CLI regression tests for tuned JSON output, out-of-range clamping, Markdown parameter rendering, and usage documentation.

## Changed Files

- `docs/checkpoints/phase-2-backtest-cli-parameters.md`
- `src/app/api/backtest/route.ts`
- `src/cli/index.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/cli.test.ts`

## Database Migrations

None.

This checkpoint only changes read-only CLI parameter handling and unit tests.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/cli.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test -- tests/unit/cli.test.ts tests/unit/backtest.test.ts
npm.cmd --silent run cli -- backtest --capital-ex 750 --scan-top 30 --min-roi 0.03 --min-liquidity 10 --max-trades 3 --max-trades-per-type 1 --format markdown
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
git diff --check
npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes
npm.cmd exec --package vercel@54.9.1 -- vercel inspect https://pot-puce-seven.vercel.app
```

## Verification Result

- Focused CLI/API tests passed: 2 files, 19 tests.
- Focused CLI tests passed: 1 file, 12 tests.
- Typecheck passed.
- Lint passed.
- Backtest CLI Markdown probe rendered:
  - `# Backtest Parameters`,
  - `capital: 750 Ex`,
  - `scan top: 30`,
  - `min ROI: 3.00%`,
  - `max trades per window: 3`,
  - `# Backtest Summary`.
- Full unit suite passed: 22 files, 234 tests.
- Production build passed and generated `/api/backtest` and `/backtest`.
- `git diff --check` passed with only Git line-ending warnings for tracked TypeScript files.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because local cache freshness, remote sync, local sync, and protected cron readiness remain blocked or stale.
  - blocked requirements remain `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and `CRON_SECRET or POE2ARB_REFRESH_SECRET`.
  - bounded Phase 1 unit suite passed: 11 files, 162 tests.

## Data Verification

- No Postgres rows were written.
- The backtest CLI command wrote only the ignored local `data/latest-backtest.json` cache.
- No tracked cache or fixture files were changed.

## Strategy Test Result

- No strategy generation, ranking, graph search, ROI formula, wear calculation, liquidity filter, or playbook logic changed.
- The CLI now exposes the same replay controls already accepted by `runBacktest`.
- Existing no-look-ahead backtest coverage and full strategy test coverage still pass.

## UI / Browser Verification

Not applicable for this checkpoint.

The change is a CLI/reporting enhancement. Production build verification covered the app routes.

## Production Deployment Verification

- Implementation commit `fa25e82d27982cc5e7208e448782d60736ced035` was pushed to `origin/main`.
- Git tag `phase-2-backtest-cli-parameters-prod` was pushed.
- Manual production deploy command was attempted:
  - `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
- Vercel deployment is externally blocked:
  - `Error: Your Team exceeded our fair use limits and has been blocked.`
  - `Learn More: http://vercel.link/fair-use`
- Production alias inspection still points to the previous ready deployment:
  - alias: `https://pot-puce-seven.vercel.app`
  - deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - deployment url: `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
  - created: `Fri Jun 12 2026 22:58:02 GMT+0800`

## Known Risks

- The `from` and `to` CLI parameters label the replay window through the existing `runBacktest` option contract; they do not add new historical state filtering in this checkpoint.
- Production deployment remains dependent on the connected Vercel account accepting a new deploy.
- `phase verify` remains operationally blocked until production and local warehouse credentials plus protected cron secrets are configured.
- Production deployment remains externally blocked by the Vercel team fair-use limit, so the pushed implementation is not serving from the production alias yet.

## Next Checkpoint

Continue Phase 2 and Reports/API work by adding persisted backtest run evidence or by resolving the external Vercel/Postgres environment blockers.

## Commit Hash

`fa25e82d27982cc5e7208e448782d60736ced035`

## Git Tag

`phase-2-backtest-cli-parameters-prod`
