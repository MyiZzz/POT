# Checkpoint: phase-2-route-graph-audit-cli-report

## Phase

Phase 2: Short-Term Arbitrage Engine

## Objective

Make route graph audit interpretation exportable through CLI/report workflows, not only visible in the scanner UI or JSON strategy API.

## Completed Work

- Added `routeGraphAuditMarkdown` as a standalone report renderer for route graph audit counters, pressure, interpretation guidance, and representative drops.
- Added the route graph audit report block to `scan --format markdown`.
- Added the route graph audit report block to `report --format markdown`.
- Expanded `report --format json` to include the full `dryRun` object so JSON reports carry `graphAudit`, `graphAuditGuide`, notes, and validation target.
- Added unit coverage for the standalone markdown report block.

## Changed Files

- `src/cli/index.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

No new migration. This checkpoint improves CLI/report observability for existing strategy graph telemetry.

## Commands Run

```bash
npm.cmd test -- tests/unit/strategies.test.ts
npm.cmd run typecheck
npm.cmd --silent run cli -- scan --top 3 --min-roi 0.03 --min-liquidity 10 --format markdown
npm.cmd --silent run cli -- report --top 3 --format json
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- sources validate --format json
npm.cmd --silent run cli -- data refresh --dry-run --format json
npm.cmd --silent run cli -- data audit --remote --local --format json
npm.cmd --silent run cli -- report --top 3 --format markdown
git diff --check
git diff -U0 | Select-String -Pattern 'DATABASE_URL|POT_LOCAL_DATABASE_URL|CRON_SECRET|VERCEL|TOKEN|SECRET|PASSWORD|PRIVATE KEY|BEGIN RSA|BEGIN OPENSSH' -CaseSensitive
```

## Verification Result

- Target strategy tests passed: 1 file, 16 tests.
- Full test suite passed: 8 files, 79 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `eslint . --max-warnings=0`.
- Production build passed and generated all current app and API routes.
- `scan --format markdown` output included `# Route Graph Audit`, `How To Read It`, `maxEdges drops`, and route graph pressure text.
- `report --format markdown` output included `# PoE2 Manual Arbitrage Dry Run`, `# Route Graph Audit`, `How To Read It`, and `Representative Drops`.
- `report --format json` returned `dryRun.graphAudit`, `dryRun.graphAuditGuide`, 3 strategies for `--top 3`, and the guide summary.
- `git diff --check` passed with only existing CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values.

## Data Verification

- `sources validate --format json` reported POE2Scout `ok` with 12 sample items, poe2db `ok` with 1 sample item, poe.ninja `degraded` on current public endpoint 400 responses, reference-only sources degraded, and GGG CX API disabled without credentials.
- `data refresh --dry-run --format json` reported `dryRun: true`, `localCacheWritten: false`, `postgresWritten: false`, 1080 assets, 1080 market snapshots, 1400 exchange pairs, 7522 item history rows, 7522 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T19:00:00.000Z`, and latest snapshot hash `89274f43a63eaa5241cbdef9eb8ff046f3faf38e443b76c1d9f7ec64d304ce76`.
- The dry run reported notes for 38 skipped POE2Scout history points, 16 ignored item metadata fields, poe.ninja endpoint unavailability, and static PoE2DB recipe-reference constraints.
- `data audit --remote --local --format json` reported cached local counts: 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7521 item history rows, 7521 daily market stats, 30 raw samples, refreshed at `2026-06-09T16:11:40.787Z`, latest snapshot hour `2026-06-09T16:00:00.000Z`, and latest snapshot hash `945a88b1518af1a047b8dd6f40a8830ac8602141374f2673a410ac71908d1c3e`.
- Remote and local warehouse comparisons remain `not_configured` because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## UI / Browser Verification

No browser server was started for this checkpoint. The change is limited to CLI/report output and shared markdown formatting; the production build verifies the app bundle still compiles.

## Known Risks

- The new Markdown block improves exportability and interpretation; it does not change strategy ranking or graph cap values.
- `report --format json` now includes both `dryRun.strategies` and the legacy top-level `strategies` field for compatibility, so consumers may see duplicated strategy arrays.
- Cloud/local Postgres verification remains blocked until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.
- `poe.ninja` remains degraded with current public endpoint behavior; POE2Scout remains the primary live source.

## Next Checkpoint

Continue Phase 1 by configuring Postgres credentials for real migration and sync validation, or, while credentials remain unavailable, add CSV/JSON export parity for route graph audit counters and representative drops.

## Commit Hash

`d8acb7ba0beba90adb0e284c6ee5841a2c276d3b`

## Git Tag

`phase-2-route-graph-audit-cli-report`
