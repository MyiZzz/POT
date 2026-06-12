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

Pending implementation commit, tag, push, and Vercel production deploy attempt.

## Known Risks

- Unknown family or label values intentionally parse to no filter, matching the existing Web/API parser behavior.
- `phase verify` remains operationally blocked until production and local warehouse credentials plus protected cron secrets are configured.

## Next Checkpoint

Continue CLI/API parity work by checking any remaining goal.md command surfaces that still lag the Web/API research workflows.

## Commit Hash

Pending.

## Git Tag

Pending.
