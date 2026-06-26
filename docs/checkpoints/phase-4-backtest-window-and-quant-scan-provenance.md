# Phase 4 Backtest Window And Quant Scan Provenance

- checkpoint name: phase-4-backtest-window-and-quant-scan-provenance
- phase: Phase 4 - Long-Term Quant Signal Engine
- objective: Reject misleading backtest windows and keep CLI quant signal exports traceable.
- commit hash: be535c118b082b3f24a36ff6b69a61c9d1244ab4
- git tag: phase-4-backtest-window-and-quant-scan-provenance

## Completed Work

- Added shared backtest window validation for `from` and `to` values.
- Rejected invalid `/api/backtest` windows with a `400` JSON error before generating replay evidence.
- Rejected invalid CLI `backtest --from/--to` windows before saving latest backtests or attempting Postgres persistence.
- Rejected invalid CLI `quant backtest --max-windows` values before generating reports or persistence payloads.
- Passed existing CLI `quant scan` filters into CSV and Markdown exporters so artifacts include filter provenance.

## Changed Files

- `src/app/api/backtest/route.ts`
- `src/cli/index.ts`
- `src/lib/simulation/backtest.ts`
- `tests/unit/backtest.test.ts`
- `tests/unit/cli.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/backtest.test.ts
npm.cmd test -- tests/unit/cli.test.ts -t "rejects invalid quant backtest max windows before persistence"
npm.cmd test -- tests/unit/cli.test.ts -t "rejects invalid backtest windows before saving or persistence"
npm.cmd test -- tests/unit/cli.test.ts -t "filters quant scan CSV output by signal family"
npm.cmd test -- tests/unit/cli.test.ts -t "renders quant scan Markdown with filter provenance"
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- src/app/api/backtest/route.ts src/cli/index.ts src/lib/simulation/backtest.ts tests/unit/backtest.test.ts tests/unit/cli.test.ts | Select-String -Pattern 'postgres(ql)?://[^\s"'']+|sk-[A-Za-z0-9]|VERCEL_TOKEN=|DATABASE_URL=|POT_LOCAL_DATABASE_URL='
```

## Verification Result

- Focused backtest tests: 9 passed.
- Focused CLI `quant backtest --max-windows` test: 1 passed, 74 skipped.
- Focused CLI backtest window test: 1 passed, 74 skipped.
- Focused CLI quant scan CSV provenance test: 1 passed, 76 skipped.
- Focused CLI quant scan Markdown provenance test: 1 passed, 76 skipped.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 508 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan: no matches.

## Backtest Window Verification

- `/api/backtest?from=not-a-date&to=also-bad` now returns `400` with `Invalid from: not-a-date. Use an ISO date or timestamp.`
- `/api/backtest?from=2026-06-30&to=2026-06-01` now returns `400` with `Invalid backtest window: from must be before or equal to to.`
- CLI `backtest --from not-a-date --to 2026-06-07 --persist-postgres --format json` exits before emitting trades or persistence output.
- CLI `backtest --from 2026-06-30 --to 2026-06-01 --persist-postgres --format json` exits before emitting trades or persistence output.

## Quant Export Verification

- CLI `quant backtest --max-windows nope --persist-postgres --format json` now exits with `Invalid --max-windows: nope. Use a positive integer.`
- CLI `quant scan --family trend_momentum --label watch --top 5 --format csv` now includes `filter_family`, `filter_label`, and `filter_top`.
- CLI `quant scan --family trend_momentum --label watch --top 5 --format markdown` now includes the matching filter lines.

## Known Risks

- Previously tolerated invalid backtest date windows now fail explicitly.
- This checkpoint validates backtest window labels but does not yet change the underlying fixture replay window selection.
- Local warehouse verification remains blocked until Docker/Compose and `POT_LOCAL_DATABASE_URL` are configured.
- Vercel deployment configuration remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Keep local-first hardening going; the next small optional cleanup candidates are the ponytail-audit simplifications in market fee/liquidity/source registry helpers.
