# Checkpoint: phase-1-route-graph-audit-dry-runs

## Phase

Phase 1: Postgres Data Foundation

## Objective

Make dry-run strategy scans report how the route graph normalizes, filters, and truncates exchange edges so route candidates remain explainable before Postgres persistence is enabled.

## Completed Work

- Added structured `ExchangeGraphAudit` output to exchange graph construction.
- Reported input edge count, duplicate directed edge collapse count, invalid-rate filtering, low-confidence filtering, `maxEdges` truncation, adjacency size, and `maxOutgoing` truncation.
- Added representative dropped-edge samples for both `max_edges` and `max_outgoing` truncation.
- Centralized the default route graph scan options so strategy generation and dry-run audit use the same `minConfidence`, `maxEdges`, and `maxOutgoing` values.
- Added `graphAudit` to dry-run JSON/API output.
- Added graph audit and dropped-edge notes to dry-run notes.
- Made CLI markdown scan output print dry-run notes instead of hiding them.
- Added unit coverage for graph audit counts, dropped-edge samples, and dry-run note exposure.

## Changed Files

- `src/cli/index.ts`
- `src/lib/simulation/dryRun.ts`
- `src/lib/strategies/graph/buildExchangeGraph.ts`
- `src/lib/strategies/graph/graphTypes.ts`
- `src/lib/strategies/triangularArbitrage.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

No new migration. This checkpoint improves scan observability and CLI/API audit output while Cloud/local Postgres credentials remain unavailable.

## Commands Run

```bash
npm.cmd test -- tests/unit/strategies.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- scan --dry-run --top 5 --format json
npm.cmd --silent run cli -- scan --dry-run --top 3 --format markdown
npm.cmd --silent run cli -- sources validate --format json
npm.cmd --silent run cli -- data refresh --dry-run --format json
npm.cmd --silent run cli -- data audit --remote --local --format json
git diff --check
git diff -U0 | Select-String -Pattern 'DATABASE_URL|POT_LOCAL_DATABASE_URL|CRON_SECRET|VERCEL|TOKEN|SECRET|PASSWORD|PRIVATE KEY|BEGIN RSA|BEGIN OPENSSH' -CaseSensitive
```

## Verification Result

- Target strategy test passed: 1 file, 14 tests.
- Full test suite passed: 8 files, 77 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `--max-warnings=0`.
- Production build passed and generated all current app and API routes.
- `git diff --check` passed with only existing CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values.

## CLI Verification

- `scan --dry-run --top 5 --format json` returned `graphAudit` with 1400 input edges, 0 duplicate directed edges, 0 invalid-rate edges, 0 low-confidence edges, 1400 eligible edges, 180 retained edges, 1220 edges dropped by `maxEdges`, 107 adjacency edges, and 73 retained edges dropped by `maxOutgoing`.
- JSON dropped-edge samples included `max_edges` examples such as `breachlords-amalgam->divine`, `divine->breachlords-amalgam`, and `uncut-spirit-gem-20->divine`.
- JSON dropped-edge samples also included `max_outgoing` examples such as `divine->rigwalds-ferocity`, `divine->voranas-siege`, and `divine->annul`.
- `scan --dry-run --top 3 --format markdown` printed a `Dry-run notes` section with the graph audit and high-impact dropped-edge sample note.

## Data Verification

- `sources validate --format json` reported POE2Scout `ok` with 12 sample items, poe2db `ok` with 1 sample item, poe.ninja `degraded` on current public endpoint 400 responses, reference-only sources degraded, and GGG CX API disabled without credentials.
- `data refresh --dry-run --format json` reported `dryRun: true`, `localCacheWritten: false`, `postgresWritten: false`, 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7521 item history rows, 7521 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T16:00:00.000Z`, and latest snapshot hash `b5fdd96297a9ceee94b97d7540afb0c3b5d38d74b9a439b2ed93e0f2485046e6`.
- The dry run reported POE2Scout `degraded` with notes for 32 skipped history points and 16 ignored item metadata fields.
- `data audit --remote --local --format json` reported cached local counts: 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7521 item history rows, 7521 daily market stats, 30 raw samples, refreshed at `2026-06-09T16:11:40.787Z`, latest snapshot hour `2026-06-09T16:00:00.000Z`, and latest snapshot hash `945a88b1518af1a047b8dd6f40a8830ac8602141374f2673a410ac71908d1c3e`.
- Remote and local warehouse comparisons remain `not_configured` because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## Strategy Test Result

- Graph audits now prove duplicate collapse, invalid/low-confidence filtering, `maxEdges` truncation, and `maxOutgoing` truncation with fixture data.
- Dry-run strategy scans now expose route graph audit details in both structured output and human-readable CLI notes.
- Existing recipe, cross-source, triangle, quadrilateral, graph route execution, benchmark, scanner filter, strategy lookup, dashboard, database, market browser, quant, source, and backtest tests still passed.

## UI / Browser Verification

No UI rendering code changed. `npm.cmd run build` verified all app routes still compile and generate. Strategy API responses inherit the new dry-run `graphAudit` field through existing `runDryRun` output.

## Known Risks

- This checkpoint proves graph audit visibility, tests, build, and dry-run data shape; it still does not prove live Cloud Postgres persistence.
- Dry-run graph audit is a reporting pass that uses the same exported route graph options as strategy generation.
- High-impact dropped-edge samples are representative, not a complete export of all dropped edges.
- `poe.ninja` remains degraded with current public endpoint behavior; POE2Scout remains the primary source.
- Cloud/local Postgres verification remains blocked until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.

## Next Checkpoint

Continue Phase 1 by configuring Postgres credentials for real migration and sync validation, or, while credentials remain unavailable, surface graph audit summaries in the scanner/dashboard UI and strategy API documentation.

## Commit Hash

`b65eb3dd4998ebee730b947c7856bba845e09580`

## Git Tag

`phase-1-route-graph-audit-dry-runs`
