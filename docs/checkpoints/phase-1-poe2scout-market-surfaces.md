# Checkpoint: phase-1-poe2scout-market-surfaces

## Phase

Phase 1: Postgres data foundation.

## Objective

Expand POE2Scout ingestion beyond the original narrow currency category list so the warehouse-ready market state covers more of the publicly documented market and item surfaces.

## Completed Work

- Added POE2Scout `/Items/Categories` discovery.
- Replaced the narrow hard-coded category loop with dynamic currency category ingestion, while keeping the previous category list as a fallback.
- Added paginated `/Currencies/ByCategory` collection.
- Added paginated `/Uniques/ByCategory` collection for discovered unique item categories.
- Normalized unique item category results into market snapshots with stable `unique-{ItemId}` asset ids, item type subcategories, icon URLs, metadata, current price, quantity, and history points where available.
- Updated POE2Scout source registry and data-source documentation to include category discovery and unique item category prices.
- Added unit coverage for dynamic currency category discovery, unique category discovery, and fallback category behavior.

## Changed Files

- `docs/data-sources.md`
- `src/lib/sources/poe2scout.ts`
- `src/lib/sources/sourceRegistry.ts`
- `tests/unit/sources.test.ts`

## Database Migrations

None. The expanded market state still maps into the existing Phase 1 warehouse tables.

## Commands Run

```bash
npm.cmd test -- tests/unit/sources.test.ts
npm.cmd test -- tests/unit/sources.test.ts tests/unit/refresh.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run cli -- sources validate --format json
npm.cmd exec -- tsx -e "[live POE2Scout coverage and strategy probe]"
npm.cmd run build
npm.cmd run cli -- data refresh --dry-run --format json
npm.cmd run cli -- db migrate --dry-run --local --format json
npm.cmd run cli -- data audit --remote --format json
npm.cmd run cli -- data audit --local --format json
git diff --check
```

Also ran a changed-diff sensitive-word scan. No actual credential values were found.

## Verification Result

- `npm.cmd test -- tests/unit/sources.test.ts`: passed, 4 tests.
- `npm.cmd test -- tests/unit/sources.test.ts tests/unit/refresh.test.ts`: passed, 6 tests.
- `npm.cmd run typecheck`: passed with `next typegen && tsc --noEmit`.
- `npm.cmd run lint`: passed.
- `npm.cmd test`: passed, 8 files and 56 tests.
- `sources validate --format json`: passed. POE2Scout returned ok through dynamic category discovery; poe2db returned ok; poe.ninja remained degraded with HTTP 400 validation errors; reference-only sources remained degraded/disabled as expected.
- Live POE2Scout coverage probe: passed with 1079 snapshots, 1400 exchange edges, 30 raw samples, and 446 unique item snapshots.
- Live category sample included armour, weapon, accessory, ritual, uncutgems, lineagesupportgems, ultimatum, abyss, incursion, idol, vaultkeys, breach, delirium, runes, essences, currency, fragments, and vaal.
- Live strategy probe on the expanded market state returned 20 candidates across cross-currency, recipe, and triangle families.
- `npm.cmd run build`: passed and generated all current app/API routes.
- `data refresh --dry-run --format json`: passed with `dryRun=true`, `localCacheWritten=false`, `postgresWritten=false`, 1079 assets/snapshots, 1400 exchange pairs, 7305 item-history rows, 7305 daily market stats, and 30 raw samples.
- `db migrate --dry-run --local --format json`: passed with target `local`, env var `POT_LOCAL_DATABASE_URL`, and `connectionRequired=false`.
- `data audit --remote --format json`: passed and reported `DATABASE_URL` is not configured.
- `data audit --local --format json`: passed and reported `POT_LOCAL_DATABASE_URL` is not configured.
- `git diff --check`: passed.

## Strategy Test Result

Existing strategy tests passed in the full suite. A live expanded-state probe still generated 20 candidates across existing strategy families, so the larger snapshot set did not break scanner generation.

## UI / Browser Verification

No UI code changed. `npm.cmd run build` passed. Production deployment should verify API/page health and refresh the production cache after deploy.

## Known Risks

- Cloud Postgres write behavior remains unverified because `DATABASE_URL` is not configured.
- Local Postgres write behavior remains unverified because `POT_LOCAL_DATABASE_URL` is not configured.
- The local cached `data/market-state.json` was not rewritten by dry-run verification, so local `data audit` still reports the previous cached 385-snapshot state until a non-dry-run refresh updates local or Blob storage.
- POE2Scout category discovery and unique item pages are public API surfaces and may change shape; tests cover category discovery and live dry-run covered the current response shape on 2026-06-09.

## Next Checkpoint

Configure a real Postgres target, run `db migrate`, then verify full expanded ingestion with `data refresh --persist-postgres`, repeated ingestion idempotency, `data audit`, and `sync pull`.

## Commit Hash

Implementation commit: `fb550325625830cefdb884257e4d64158cf84cf6`

## Git Tag

`phase-1-poe2scout-market-surfaces`
