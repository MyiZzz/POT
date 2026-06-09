# Checkpoint: phase-1-route-stock-capacity-fallback

## Phase

Phase 1: Postgres Data Foundation

## Objective

Use persisted exchange-pair stock as a route capacity fallback when volume is unavailable, so scanner sizing can benefit from the liquidity fields already normalized from POE2Scout.

## Completed Work

- Added a graph route capacity helper with explicit precedence: valid `volumeEx`, then valid `stock`, then the existing conservative default of 100 Ex.
- Kept route sizing conservative when both volume and stock are missing or malformed.
- Preserved volume as the preferred capacity signal when both volume and stock exist.
- Added strategy tests covering stock-only capacity, volume-over-stock precedence, and fallback behavior for malformed capacity fields.

## Changed Files

- `src/lib/strategies/graph/routePricing.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

No new migration. This checkpoint consumes existing normalized `ExchangeRateEdge.stock` data and does not change persisted schema.

## Commands Run

```bash
npm.cmd test -- tests/unit/strategies.test.ts
npm.cmd run typecheck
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

- Target strategy test passed: 1 file, 11 tests.
- Full test suite passed: 8 files, 74 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `--max-warnings=0`.
- Production build passed and generated all current app and API routes.
- `git diff --check` passed with only existing CRLF normalization warnings.
- Changed-diff credential scan found no credential-shaped values.

## Data Verification

- `sources validate --format json` reported POE2Scout `ok` with 12 sample items, poe2db `ok` with 1 sample item, poe.ninja `degraded` on current public endpoint 400 responses, reference-only sources degraded, and GGG CX API disabled without credentials.
- `data refresh --dry-run --format json` reported `dryRun: true`, `localCacheWritten: false`, `postgresWritten: false`, 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7521 item history rows, 7521 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T14:00:00.000Z`, and latest snapshot hash `d0e61727ac921251877e57f134971d1470d0eff289409a0983d444d893dde4ad`.
- The dry run reported POE2Scout `degraded` with notes for 32 skipped history points and 16 ignored item metadata fields.
- `data audit --remote --local --format json` reported cached local counts: 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7520 item history rows, 7520 daily market stats, 30 raw samples, refreshed at `2026-06-09T12:14:09.255Z`, latest snapshot hour `2026-06-09T12:00:00.000Z`, and latest snapshot hash `09d830e95cb366548884850381e8b3a087b9a36f512569fad2d11499ccc86c03`.
- Remote and local warehouse comparisons remain `not_configured` because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## Strategy Test Result

- Route capacity now uses stock as a fallback only when volume is unavailable or malformed.
- Existing recipe, cross-source, triangular, quadrilateral, benchmark, scanner filter, and strategy lookup tests still passed.

## UI / Browser Verification

No UI rendering code changed. `npm.cmd run build` verified all app routes still compile and generate.

## Known Risks

- This checkpoint improves scanner capacity sizing from already-normalized edge data; it still does not prove live Cloud Postgres persistence.
- Stock is a liquidity proxy, not guaranteed executable volume. Volume remains preferred when available.
- `poe.ninja` remains degraded with current public endpoint behavior; POE2Scout remains the primary source.
- Cloud/local Postgres verification remains blocked until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.

## Next Checkpoint

Continue Phase 1 by configuring Postgres credentials for real migration and sync validation, or, while credentials remain unavailable, add fixture coverage for POE2Scout exchange-pair rate and reverse-rate consistency that protects graph strategy route math.

## Commit Hash

`540ed189fa22671609d3a1bf88cd2a4da5189ca5`

## Git Tag

`phase-1-route-stock-capacity-fallback`
