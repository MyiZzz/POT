# Checkpoint: phase-3-strategy-api-report-exports

## Phase

Phase 3: Market Browser And Research UI

## Objective

Expose latest strategy scans and strategy detail as portable API reports, then make production smoke verify both the strategy list and a live strategy detail endpoint.

## Completed Work

- Added `format=markdown` / `format=md` support to `/api/strategies`.
- Added `format=csv` support to `/api/strategies`.
- Added `format=markdown` / `format=md` support to `/api/strategies/[id]`.
- Added a strategy detail Markdown report with route evidence, playbook, risk/source sections, and benchmark family summary.
- Extended production smoke to verify `/api/strategies?top=5`, `/api/strategies?format=markdown&top=5`, and `/api/strategies?format=csv&top=5`.
- Extended production smoke to extract a real strategy id from `/api/strategies?top=5` and verify strategy detail JSON plus Markdown.
- Updated README and deployment docs for strategy API export formats and smoke coverage.

## Changed Files

- `README.md`
- `docs/checkpoints/phase-3-strategy-api-report-exports.md`
- `docs/deployment.md`
- `src/app/api/strategies/[id]/route.ts`
- `src/app/api/strategies/route.ts`
- `src/lib/ingestion/productionSmoke.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/productionSmoke.test.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

None.

This checkpoint only adds cache-backed API export surfaces and deployment verification coverage.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/strategies.test.ts tests/unit/productionSmoke.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
```

## Verification Result

- Targeted strategy API and production smoke tests passed: 2 files, 30 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 18 files, 184 tests.
- Production build passed and generated `/api/strategies` plus `/api/strategies/[id]`.

## Strategy Test Result

- `/api/strategies?format=markdown&top=5` returns `text/markdown` and includes `# Strategy Scan`.
- `/api/strategies?format=csv&top=5` returns `text/csv` and includes `net_roi`.
- `/api/strategies/[id]?format=markdown` returns `text/markdown` and includes `# Strategy Detail:`, benchmark family evidence, and the manual boundary.
- Production smoke unit coverage now fails if `/api/strategies` cannot provide a strategy id for detail probes.

## UI / Browser Verification

No browser UI changed. `npm.cmd --silent run build` verified the app and API route graph compiles.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- Strategy reports remain cache-backed until `DATABASE_URL` and persisted strategy runs are configured.
- Phase 1 remains blocked on `DATABASE_URL`, remote sync, and local sync.
- The production smoke detail probe depends on `/api/strategies?top=5` returning at least one current strategy.

## Next Checkpoint

Deploy this API report update, then verify production `/api/strategies` exports, dynamic strategy detail exports, production smoke, and Phase verifier.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-3-strategy-api-report-exports-prod`
