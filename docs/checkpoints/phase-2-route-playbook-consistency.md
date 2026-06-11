# Checkpoint: phase-2-route-playbook-consistency

## Phase

Phase 2: Short-Term Arbitrage Engine

## Objective

Make graph-route strategy playbooks line up with the real route legs so triangle, quadrilateral, and multi-hop routes do not show an extra close-out action after the closing leg has already returned to the starting asset.

## Completed Work

- Updated graph route manual execution output so numbered playbook steps correspond one-to-one with exchange route legs.
- The final graph-route step now explicitly says it closes back into the starting asset.
- Kept the expected integer loop output as a separate result summary instead of a fake extra step.
- Tightened strategy tests to assert numbered playbook step count equals the cycle length.
- Expanded `phase verify --include-unit-tests` to run `tests/unit/strategies.test.ts` alongside the Phase 1 persistence, sync, and CLI tests.
- Verified an actual scanned triangular strategy has 3 route steps and 3 numbered manual steps.

## Changed Files

- `docs/checkpoints/phase-2-route-playbook-consistency.md`
- `src/cli/index.ts`
- `src/lib/strategies/graph/executionPlan.ts`
- `tests/unit/strategies.test.ts`

## Runtime Data Updated

The verifier run refreshed the active market cache through `--refresh-cache`.

- Cache status: `fresh`
- Cache age: 0 minutes in the Phase verifier run
- Postgres rows written: no
- Tracked repository data files changed: no

## Database Migrations

None.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/strategies.test.ts tests/unit/cli.test.ts tests/unit/phaseVerification.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --refresh-cache --production-url https://pot-puce-seven.vercel.app --proxy http://127.0.0.1:7890 --include-unit-tests --format json
npm.cmd --silent run cli -- scan --top 20 --min-roi 0.02 --min-liquidity 10 --format json
npm.cmd --silent run cli -- scan --top 250 --min-roi 0.02 --min-liquidity 10 --format json
git diff --check
```

## Verification Result

- Targeted unit tests passed: 3 files, 35 tests.
- Typecheck passed.
- Lint passed.
- `git diff --check` passed.
- Full unit suite passed: 15 files, 149 tests.
- Production build passed.
- Phase verifier with cache refresh, production evidence, and expanded unit-test evidence: 15 pass, 2 warnings, 3 blocked.
- Expanded verifier unit evidence passed: 5 files, 82 tests.
- `asset_metadata_coverage` passed.
- `production_deployment_smoke` was warning because endpoints responded but Phase 1 still has external production blockers.
- `market_scope_coverage` was warning because `verisium` was missing in that refresh; core exchange/history/daily/raw evidence remained present.
- Remaining Phase verifier blockers: `remote_sync_audit`, `local_sync_audit`, and `cron_readiness`.

## Data Verification

- Final Phase verifier generated at: `2026-06-11T11:37:35.043Z`.
- Market snapshots: 1107.
- Exchange pairs: 3164.
- Item history rows: 7391.
- Daily market stats: 7391.
- Raw samples: 29.
- Asset rows: 1129.
- Unique canonical asset ids: 1129.
- Icon URLs: 1129/1129 (100%).
- Metadata rows: 1129/1129.
- First seen rows: 1129/1129.
- Last seen rows: 1129/1129.
- Production Phase 1 blockers: `DATABASE_URL`, `remote sync not_configured`, `local sync not_configured`, and `Vercel Pro plan for hourly cron`.

## Strategy Test Result

- `tests/unit/strategies.test.ts` passed as part of targeted and expanded Phase verifier runs.
- Graph route execution plan test now checks:
  - integer route steps,
  - explicit dust quantities and dust value,
  - numbered manual steps equal route cycle length,
  - first step asks for visible quote verification,
  - final step closes back into the starting asset.
- Live scan sample:
  - type: `triangular`
  - title: `Exalted Orb -> Potent Liquid Contempt -> Divine Orb -> Exalted Orb`
  - strategy step count: 3
  - numbered manual step count: 3
  - final numbered manual step: closes back into `Exalted Orb`

## UI / Browser Verification

No UI code changed. The visible scanner/report behavior is affected through strategy playbook text only.

## Production Deployment Verification

To be recorded after the connected Vercel production deployment completes.

## Known Risks

- Phase 1 production readiness remains blocked by external database and cron requirements.
- POE2Scout category availability can fluctuate between refreshes; missing baseline categories remain warnings when core exchange/history/daily/raw evidence exists.
- The playbook text is still manual-execution guidance. It does not automate game input, clicking, order placement, or trading.
- Graph route search remains capacity-capped; low-retention graph audit warnings should be evaluated with backtests before widening search caps.

## Next Checkpoint

Continue Phase 2 by strengthening baseline-vs-experimental strategy promotion criteria or by adding route detail UI verification once the playbook contract is stable.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-2-route-playbook-consistency-prod`
