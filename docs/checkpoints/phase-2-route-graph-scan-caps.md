# Phase 2 Route Graph Scan Caps

Date: 2026-06-24
Phase: Phase 2
Git tag: `phase-2-route-graph-scan-caps`
Code commit: `fd7a76029695f89026a0f043482eeeb970d9d06b`

## Objective

Expose route graph breadth controls for strategy research when graph audit evidence shows useful exchange edges are capped out.

## Completed Work

- Added optional `graphMaxEdges` and `graphMaxOutgoing` scan options.
- Added CLI flags `--graph-max-edges` and `--graph-max-outgoing`.
- Made dry-run graph audit evidence use the same graph caps as the scan.
- Documented the flags in CLI usage and README.
- Added unit coverage for custom graph caps and CLI help output.

## Changed Files

- `README.md`
- `src/cli/index.ts`
- `src/lib/simulation/dryRun.ts`
- `src/lib/strategies/triangularArbitrage.ts`
- `src/lib/types.ts`
- `tests/unit/cli.test.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

- None

## Commands Run

- `npm.cmd --silent run cli -- scan --dry-run --league "Runes of Aldur" --top 3 --format json`
- `npm.cmd --silent run cli -- scan --dry-run --top 3 --graph-max-edges 40 --graph-max-outgoing 2 --format json`
- `npm.cmd test -- tests/unit/strategies.test.ts`
- `npm.cmd test -- tests/unit/cli.test.ts`
- `npm.cmd run typecheck`
- `npm.cmd run lint`
- `git diff --check`
- `npm.cmd test`
- `npm.cmd run build`
- `git ls-files .env.local .env .vercel node_modules .next data/market-state.json data/latest-strategies.json data/latest-backtest.json`

## Verification Result

- Targeted strategy tests passed: 26 tests.
- Targeted CLI tests passed: 54 tests.
- Full test suite passed: 33 files, 411 tests.
- Production build passed.
- Custom scan cap smoke showed `maxEdges: 40` and `maxOutgoing: 2` in `graphAudit`.

## Strategy Test Result

- Route graph audit now records custom scan caps and retains edge counts against those caps.
- Existing strategy math, playbook, route audit, and scanner filter tests still pass.

## UI/Browser Verification

- Not applicable; this change is CLI and strategy-engine only.

## Known Risks

- Larger graph caps can increase scan time; keep defaults unless graph audit evidence shows capped-out candidates matter.
- Production deployment still needs external Vercel/GitHub configuration before the pushed commit can deploy.

## Next Checkpoint

- Re-run deployment audit after push and continue Phase 2 or Phase 1 work that does not require missing Vercel credentials.
