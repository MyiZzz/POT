# Checkpoint: phase-3-route-graph-audit-ui

## Phase

Phase 3: Market Browser and Historical Charts

## Objective

Surface route graph audit telemetry in the scanner/dashboard UI so users can see how many exchange edges survive graph normalization, filtering, and route-search truncation before reviewing strategy candidates.

## Completed Work

- Added a reusable `RouteGraphAuditSummary` component with a full dashboard panel and a compact strategy-table strip.
- Added route graph audit KPIs to the first-screen scanner/dashboard workspace.
- Added representative dropped-edge samples to the visible dashboard panel.
- Added retained edge, `maxEdges` drop, `maxOutgoing` drop, and duplicate-edge counts above the strategy table.
- Kept the existing `graphAudit` API/data contract unchanged.
- Tightened mobile layout width constraints and text wrapping so the new audit panel does not create page-level horizontal overflow.

## Changed Files

- `src/app/globals.css`
- `src/app/page.tsx`
- `src/components/RouteGraphAuditSummary.tsx`
- `src/components/StrategyTable.tsx`

## Database Migrations

No new migration. This checkpoint is UI visibility for existing route graph audit telemetry.

## Commands Run

```bash
npm.cmd run typecheck
npm.cmd test -- tests/unit/dashboard.test.ts tests/unit/strategies.test.ts
npm.cmd run lint
npm.cmd test
npm.cmd run build
Invoke-RestMethod -Uri 'http://127.0.0.1:3000/api/strategies?top=1'
npm.cmd --silent run cli -- sources validate --format json
npm.cmd --silent run cli -- data refresh --dry-run --format json
npm.cmd --silent run cli -- data audit --remote --local --format json
git diff --check
git diff -U0 -- src/app/globals.css src/app/page.tsx src/components/StrategyTable.tsx src/components/RouteGraphAuditSummary.tsx | Select-String -Pattern 'DATABASE_URL|POT_LOCAL_DATABASE_URL|CRON_SECRET|VERCEL|TOKEN|SECRET|PASSWORD|PRIVATE KEY|BEGIN RSA|BEGIN OPENSSH' -CaseSensitive
```

## Verification Result

- Target dashboard/strategy tests passed: 2 files, 17 tests.
- Full test suite passed: 8 files, 77 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `--max-warnings=0`.
- Production build passed and generated all current app and API routes.
- Local `/api/strategies?top=1` returned `graphAudit` with 1400 input edges, 180 retained edges, 1220 `maxEdges` drops, 107 adjacency edges, and 73 `maxOutgoing` drops.
- `git diff --check` passed with only existing CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values.

## UI / Browser Verification

- Started local Next dev server on `http://127.0.0.1:3000`.
- Captured and inspected Edge headless desktop screenshot at 1440px width: route graph audit panel rendered above source health, and the StrategyTable audit strip rendered above candidate rows.
- Captured and inspected Edge headless mobile screenshots at 390px width: route graph audit panel, KPI stack, and representative drops rendered without text overlap.
- Fixed mobile layout after the first screenshot showed title/right-edge clipping; final mobile screenshot showed the shorter `Pre-ranking edge retention` title and no clipped refresh action.
- Temporary screenshots and `.tmp-next-dev*` logs were removed after inspection.
- Local dev server was stopped before finishing.

## Data Verification

- `sources validate --format json` reported POE2Scout `ok` with 12 sample items, poe2db `ok` with 1 sample item, poe.ninja `degraded` on current public endpoint 400 responses, reference-only sources degraded, and GGG CX API disabled without credentials.
- `data refresh --dry-run --format json` reported `dryRun: true`, `localCacheWritten: false`, `postgresWritten: false`, 1080 assets, 1080 market snapshots, 1400 exchange pairs, 7522 item history rows, 7522 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T18:00:00.000Z`, and latest snapshot hash `beaec50f9e9eed2ad28d1c3f4f42649c4cd4bbe7dd25425a340ca91bd9ba6186`.
- The dry run reported POE2Scout `degraded` with notes for 38 skipped history points and 16 ignored item metadata fields.
- `data audit --remote --local --format json` reported cached local counts: 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7521 item history rows, 7521 daily market stats, 30 raw samples, refreshed at `2026-06-09T16:11:40.787Z`, latest snapshot hour `2026-06-09T16:00:00.000Z`, and latest snapshot hash `945a88b1518af1a047b8dd6f40a8830ac8602141374f2673a410ac71908d1c3e`.
- Remote and local warehouse comparisons remain `not_configured` because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## Strategy Test Result

- Strategy graph audit numbers remain produced by the same dry-run scan path used by the scanner and strategy API.
- Existing recipe, cross-source, triangle, quadrilateral, graph route execution, benchmark, scanner filter, strategy lookup, dashboard, database, market browser, quant, source, and backtest tests still passed.

## Known Risks

- This checkpoint improves product visibility for existing route graph audit telemetry; it does not complete Cloud Postgres persistence.
- Representative dropped-edge samples are intentionally capped and are not a full dropped-edge export.
- SourceHealth tables still use an internal horizontal scroll on narrow mobile screens because the source policy text is table-shaped.
- `poe.ninja` remains degraded with current public endpoint behavior; POE2Scout remains the primary source.
- Cloud/local Postgres verification remains blocked until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.

## Next Checkpoint

Continue Phase 1 by configuring Postgres credentials for real migration and sync validation, or, while credentials remain unavailable, add scanner/API documentation for interpreting graph audit drops and route-search caps.

## Commit Hash

`5991a372fc49df6847a686e7877ddbbee8977962`

## Git Tag

`phase-3-route-graph-audit-ui`
