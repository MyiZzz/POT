# Phase 4 Quant Observed Horizon Evidence

Date: 2026-06-27
Phase: Phase 4
Git tag: `phase-4-quant-observed-horizon-evidence`
Commit: this checkpoint commit

## Objective

Expose how far quant backtest trades actually look ahead when sparse cache windows force a later close than the requested `horizonHours`.

## Completed Work

- Kept `horizonHours` as the requested backtest horizon for compatibility.
- Added per-trade `observedHorizonHours` based on `closedAt - openedAt`.
- Added report-level observed horizon evidence: `min`, `median`, and `max`.
- Added a report note when sparse cache windows make observed horizons exceed the requested horizon.
- Surfaced observed horizon evidence in JSON/API output through the shared report object.
- Added Markdown summary output for observed horizon hours.
- Appended CSV observed horizon columns while preserving existing columns through `reason`.
- Tightened quant backtest CLI/API/report tests for JSON, Markdown, and CSV evidence.
- Fixed a scanner CSV test assumption that coupled different API format requests by first-row ordering.

## Changed Files

- `src/lib/quant/backtest.ts`
- `src/lib/reports/markdown.ts`
- `src/lib/reports/quantCsv.ts`
- `tests/unit/cli.test.ts`
- `tests/unit/quantSignals.test.ts`
- `tests/unit/strategies.test.ts`
- `docs/checkpoints/phase-4-quant-observed-horizon-evidence.md`

## Verification

- Focused quant backtest report tests passed: `11 passed | 30 skipped`.
- Focused quant backtest CLI tests passed: `6 passed | 79 skipped`.
- Focused scanner CSV regression test passed: `1 passed | 38 skipped`.
- Typecheck passed: `npm.cmd run typecheck`.
- Lint passed: `npm.cmd run lint`.
- Full test suite passed: `39 files`, `529 tests`.
- Production build passed earlier on the runtime diff: `npm.cmd run build`.
- Code review agent reported no Critical, Important, or Minor issues.

## Known Blockers

- Vercel deployment recovery remains intentionally deferred per the local-first instruction.
- The connected Vercel deploy workflow is still expected to fail until `VERCEL_TOKEN` is configured.

## Strategy Test Result

- Not a strategy math change.
- The only strategy test edit removes cross-format first-row ordering coupling and keeps CSV playbook evidence coverage.

## Next Checkpoint

- Pause development after pushing this checkpoint, per user instruction.
