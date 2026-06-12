# Checkpoint: phase-4-quant-cli-filters

## Phase

Phase 4: quant research CLI parity.

## Objective

Bring the first-class CLI quant commands up to the same research filter surface already exposed by the Web/API quant views.

## Completed Work

- Added `--family` and `--label` support to `npm run cli -- quant scan`.
- Reused the shared quant family and label parsers so CLI aliases match Web/API aliases.
- Reused `filterQuantSignalReport` for CLI scan output and built scan source reports from the full quant source signal pool before applying filters.
- Added `--family` and `--label` support to `npm run cli -- quant backtest`.
- Normalized CLI `--top` to a non-negative integer before quant scan/backtest selection.
- Updated CLI usage text and supported-format documentation for quant CSV exports.
- Added command-boundary CLI regression tests for filtered quant scan CSV and filtered quant backtest JSON.

## Changed Files

- `docs/checkpoints/phase-4-quant-cli-filters.md`
- `src/cli/index.ts`
- `tests/unit/cli.test.ts`

## Database Migrations

None.

This checkpoint only changes CLI argument wiring, CLI help text, and unit tests.

## Commands Run

```bash
npm.cmd --silent run cli -- quant scan --family trend_momentum --top 5 --format csv
npm.cmd --silent run cli -- quant backtest --family trend_momentum --label watch --top 8 --max-windows 6 --format json
npm.cmd --silent test -- tests/unit/cli.test.ts tests/unit/quantSignals.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent test
npm.cmd --silent run lint
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes
npm.cmd exec --package vercel@54.9.1 -- vercel inspect https://pot-puce-seven.vercel.app
```

## Verification Result

- Filtered quant scan CLI probe passed and returned 5 CSV rows with `family=trend_momentum`.
- Filtered quant backtest CLI probe passed and returned JSON trades with `family=trend_momentum` and `label=Watch`.
- Targeted CLI and quant tests passed: 2 files, 29 tests.
- Typecheck passed.
- Full unit suite passed: 22 files, 227 tests.
- Lint passed.
- Production build passed and generated `/api/quant` and `/api/quant/backtest`.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because local cache freshness, remote sync, local sync, and protected cron readiness remain blocked or stale.
  - blocked requirements remain `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and `CRON_SECRET or POE2ARB_REFRESH_SECRET`.
  - bounded Phase 1 unit suite passed: 11 files, 158 tests.

## Data Verification

- No cache files or Postgres rows were written.
- Quant persistence remains opt-in through `--persist-postgres`; this checkpoint did not enable persistence by default.
- The CLI probes read the existing local cache only.

## Strategy Test Result

No strategy generation, ranking, persistence, or execution-playbook logic changed in this checkpoint.

## UI / Browser Verification

Not applicable for this checkpoint.

The change is CLI-only. Production build verification covered the route graph and confirmed the quant API routes still compile.

## Production Deployment Verification

- Implementation commit `0dc52c2eeec73f8c821db339872aff6a4d36818a` was pushed to `origin/main`.
- Git tag `phase-4-quant-cli-filters-prod` was pushed.
- Manual production deploy command was attempted:
  - `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
- Vercel deployment is externally blocked:
  - `reason: deploy_failed`
  - `Error: Your Team exceeded our fair use limits and has been blocked.`
  - `Learn More: http://vercel.link/fair-use`
- Production alias inspection still points to the previous ready deployment:
  - alias: `https://pot-puce-seven.vercel.app`
  - deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - deployment url: `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
  - created: `Fri Jun 12 2026 22:58:02 GMT+0800`

## Known Risks

- Unknown family or label values intentionally parse to no filter, matching the existing Web/API parser behavior.
- `phase verify` remains operationally blocked until production and local warehouse credentials plus protected cron secrets are configured.
- Production deployment remains externally blocked by the Vercel team fair-use limit, so the pushed implementation is not serving from the production alias yet.

## Next Checkpoint

Continue CLI/API parity work by checking any remaining goal.md command surfaces that still lag the Web/API research workflows.

## Commit Hash

`0dc52c2eeec73f8c821db339872aff6a4d36818a`

## Git Tag

`phase-4-quant-cli-filters-prod`
