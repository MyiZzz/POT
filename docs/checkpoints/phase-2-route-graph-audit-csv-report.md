# Checkpoint: phase-2-route-graph-audit-csv-report

## Phase

Phase 2: Short-Term Arbitrage Engine

## Objective

Add machine-readable CSV export parity for route graph audit telemetry and expose a dedicated CLI report command for audit-only output.

## Completed Work

- Added `routeGraphAuditCsv` with a single-table `row_type` layout for summary, counters, interpretation rows, and representative drops.
- Added `npm run cli -- report graph-audit --format markdown|json|csv`.
- Kept existing `scan --format csv` behavior focused on strategy rows.
- Added usage text for the new report command.
- Added unit coverage for route graph audit CSV rows, including representative drop rows from a capped test graph.

## Changed Files

- `src/cli/index.ts`
- `src/lib/reports/csv.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

No new migration. This checkpoint improves CLI/report export coverage for existing strategy graph telemetry.

## Commands Run

```bash
npm.cmd test -- tests/unit/strategies.test.ts
npm.cmd run typecheck
npm.cmd --silent run cli -- report graph-audit --format markdown
npm.cmd --silent run cli -- report graph-audit --format json
npm.cmd --silent run cli -- report graph-audit --format csv
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- sources validate --format json
npm.cmd --silent run cli -- data refresh --dry-run --format json
npm.cmd --silent run cli -- data audit --remote --local --format json
git diff --check
git diff -U0 | Select-String -Pattern 'DATABASE_URL|POT_LOCAL_DATABASE_URL|CRON_SECRET|VERCEL|TOKEN|SECRET|PASSWORD|PRIVATE KEY|BEGIN RSA|BEGIN OPENSSH' -CaseSensitive
```

## Verification Result

- Target strategy tests passed: 1 file, 17 tests.
- Full test suite passed: 8 files, 80 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `eslint . --max-warnings=0`.
- Production build passed and generated all current app and API routes.
- `report graph-audit --format markdown` output included `# Route Graph Audit`, `How To Read It`, `Representative Drops`, and `maxEdges` guidance.
- `report graph-audit --format json` returned `graphAudit`, `graphAuditGuide`, `pressure: high`, and 5 dry-run notes.
- `report graph-audit --format csv` output included `row_type,label,value`, `counter,input_edges`, `counter,max_edges_dropped`, `guide,maxEdges drops`, and `drop,representative_drop` rows.
- `git diff --check` passed with only existing CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values.

## Data Verification

- `sources validate --format json` reported POE2Scout `ok` with 12 sample items, poe2db `ok` with 1 sample item, poe.ninja `degraded` on current public endpoint 400 responses, reference-only sources degraded, and GGG CX API disabled without credentials.
- `data refresh --dry-run --format json` reported `dryRun: true`, `localCacheWritten: false`, `postgresWritten: false`, 1080 assets, 1080 market snapshots, 1400 exchange pairs, 7522 item history rows, 7522 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T19:00:00.000Z`, and latest snapshot hash `9ca1ebe14f0c8f49218ec44e77f99d72c058325f32a8e58603e76bbc0e53ed45`.
- The dry run reported notes for 38 skipped POE2Scout history points, 16 ignored item metadata fields, poe.ninja endpoint unavailability, and static PoE2DB recipe-reference constraints.
- `data audit --remote --local --format json` reported cached local counts: 1080 assets, 1080 market snapshots, 1400 exchange pairs, 7522 item history rows, 7522 daily market stats, 30 raw samples, refreshed at `2026-06-09T19:26:54.033Z`, latest snapshot hour `2026-06-09T19:00:00.000Z`, and latest snapshot hash `8c0feb8a8015a8d822ca2eb919e8acd42b92b5cbf84357c5ce6ca64ff6601e62`.
- Remote and local warehouse comparisons remain `not_configured` because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## UI / Browser Verification

No browser server was started for this checkpoint. The change is limited to CLI/report output and shared CSV formatting; the production build verifies the app bundle still compiles.

## Known Risks

- The CSV report is intentionally a mixed single table; consumers should filter by `row_type`.
- The new report command reads current market state unless `--refresh` is explicitly passed.
- The checkpoint does not change graph cap values, strategy ranking, or persistence behavior.
- Cloud/local Postgres verification remains blocked until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.
- `poe.ninja` remains degraded with current public endpoint behavior; POE2Scout remains the primary live source.

## Next Checkpoint

Continue Phase 1 by configuring Postgres credentials for real migration and sync validation, or, while credentials remain unavailable, add local fixture-backed CLI tests for the report command dispatch layer.

## Commit Hash

`4c74faa3a74ba19a906830db0e0555f69f5ab7b9`

## Git Tag

`phase-2-route-graph-audit-csv-report`
