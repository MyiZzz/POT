# Checkpoint: phase-3-route-graph-audit-guide

## Phase

Phase 3: Market Browser and Historical Charts

## Objective

Add programmatic and in-product guidance for interpreting route graph audit retention, global `maxEdges` drops, per-asset `maxOutgoing` drops, and duplicate directed-edge collapse.

## Completed Work

- Added `ExchangeGraphAuditGuide` types for API/UI consumers.
- Added `buildExchangeGraphAuditGuide` to convert raw graph audit counters into a pressure level, summary, and four reader-facing interpretation rows.
- Added `graphAuditGuide` to dry-run output so scanner APIs and dashboard data expose the same interpretation contract as the UI.
- Added the guide summary to dry-run notes for existing report consumers.
- Updated the route graph audit panel to show pressure, retained-edge interpretation, `maxEdges` guidance, `maxOutgoing` guidance, and duplicate-edge guidance.
- Added responsive guide styles and single-column mobile layout.
- Added unit coverage for guide labels, cap-specific text, dry-run notes, and API-facing shape.

## Changed Files

- `src/app/globals.css`
- `src/app/page.tsx`
- `src/components/RouteGraphAuditSummary.tsx`
- `src/lib/simulation/dryRun.ts`
- `src/lib/strategies/graph/auditGuide.ts`
- `src/lib/strategies/graph/graphTypes.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

No new migration. This checkpoint adds interpretation and UI/API documentation over existing route graph audit telemetry.

## Commands Run

```bash
git diff --check
npm.cmd test -- tests/unit/strategies.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- sources validate --format json
npm.cmd --silent run cli -- data refresh --dry-run --format json
npm.cmd --silent run cli -- data audit --remote --local --format json
Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3000/scanner'
Invoke-RestMethod -Uri 'http://127.0.0.1:3000/api/strategies?top=1'
git diff -U0 | Select-String -Pattern 'DATABASE_URL|POT_LOCAL_DATABASE_URL|CRON_SECRET|VERCEL|TOKEN|SECRET|PASSWORD|PRIVATE KEY|BEGIN RSA|BEGIN OPENSSH' -CaseSensitive
```

## Verification Result

- Target strategy tests passed: 1 file, 15 tests.
- Full test suite passed: 8 files, 78 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `eslint . --max-warnings=0`.
- Production build passed and generated all current app and API routes.
- `git diff --check` passed with only existing CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values.
- `next-env.d.ts` briefly changed during `next typegen`/dev verification and was restored because it was generated noise unrelated to this checkpoint.

## API Verification

- Local `/scanner` returned HTTP 200 and included `Route graph audit`, `How to read it`, and `Route graph search pressure`.
- Local `/api/strategies?top=1` returned `graphAuditGuide` alongside `graphAudit`.
- The local API guide reported `pressure: high`, summary `Route graph search pressure is high: 12.9% of eligible exchange edges enter cycle search after route caps.`, and 4 guide items.

## UI / Browser Verification

- Started local Next dev server on `http://127.0.0.1:3000`.
- Captured and inspected Edge headless desktop screenshot at 1440px width: the guide rendered as two readable columns beneath representative drops.
- Captured and inspected Edge headless mobile screenshot at 390px width: the guide collapsed to one readable column without text overlap.
- Temporary screenshots, `.tmp-next-dev*` logs, and empty `output` directory were removed after inspection.
- Local dev server was stopped before finishing.

## Data Verification

- `sources validate --format json` reported POE2Scout `ok` with 12 sample items, poe2db `ok` with 1 sample item, poe.ninja `degraded` on current public endpoint 400 responses, reference-only sources degraded, and GGG CX API disabled without credentials.
- `data refresh --dry-run --format json` reported `dryRun: true`, `localCacheWritten: false`, `postgresWritten: false`, 1080 assets, 1080 market snapshots, 1400 exchange pairs, 7522 item history rows, 7522 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T19:00:00.000Z`, and latest snapshot hash `1c62952dd6f375e05c00fffc6a3669824c6fbb1ea7c9ea107e1da1bde876afe6`.
- The dry run reported notes for 38 skipped POE2Scout history points, 16 ignored item metadata fields, poe.ninja endpoint unavailability, and static PoE2DB recipe-reference constraints.
- `data audit --remote --local --format json` reported cached local counts: 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7521 item history rows, 7521 daily market stats, 30 raw samples, refreshed at `2026-06-09T16:11:40.787Z`, latest snapshot hour `2026-06-09T16:00:00.000Z`, and latest snapshot hash `945a88b1518af1a047b8dd6f40a8830ac8602141374f2673a410ac71908d1c3e`.
- Remote and local warehouse comparisons remain `not_configured` because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## Known Risks

- This checkpoint improves interpretation of route graph audit caps; it does not tune the cap values.
- The pressure level is a heuristic for search breadth pressure, not a profitability or data-quality score.
- Representative dropped-edge samples remain capped and are not a full dropped-edge export.
- `poe.ninja` remains degraded with current public endpoint behavior; POE2Scout remains the primary live source.
- Cloud/local Postgres verification remains blocked until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.

## Next Checkpoint

Continue Phase 1 by configuring Postgres credentials for real migration and sync validation, or, while credentials remain unavailable, add a downloadable/CLI route graph audit report so cap/drop interpretation can be exported with scanner runs.

## Commit Hash

`ef26124cf60fedeb903975c03843454b546b38c4`

## Git Tag

`phase-3-route-graph-audit-guide`
