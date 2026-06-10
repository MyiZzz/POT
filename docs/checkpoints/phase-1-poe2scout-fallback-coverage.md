# Checkpoint: phase-1-poe2scout-fallback-coverage

## Phase

Phase 1: Postgres Data Foundation

## Objective

Broaden POE2Scout fallback market coverage so ingestion remains closer to full-market scope when category discovery is temporarily unavailable.

## Completed Work

- Expanded built-in POE2Scout currency fallback categories from 9 to 17 current public ApiId values.
- Added built-in POE2Scout unique fallback categories for 7 current public ApiId values.
- Changed category-discovery failure behavior so unique item ingestion is attempted from fallback categories instead of being skipped.
- Updated degraded-refresh tests to verify both currency and unique fallback categories are requested.
- Added unit coverage for empty unique-category discovery falling back to built-in unique categories.

## Changed Files

- `src/lib/sources/poe2scout.ts`
- `tests/unit/sources.test.ts`

## Database Migrations

None. This checkpoint only changes source fallback coverage and tests.

## Commands Run

```bash
curl.exe -fsSL --max-time 30 https://api.poe2scout.com/api/poe2/Leagues/Runes%20of%20Aldur/Items/Categories
npm.cmd test -- tests/unit/sources.test.ts
```

## Verification Result

- Live POE2Scout category discovery returned 17 currency categories and 7 unique categories.
- Targeted source tests passed: 1 file and 17 tests.

## Data Verification

- Currency fallback now covers: abyss, breach, currency, delirium, essences, expedition, fragments, idol, incursion, lineagesupportgems, ritual, runes, ultimatum, uncutgems, vaal, vaultkeys, verisium.
- Unique fallback now covers: accessory, armour, flask, jewel, map, sanctum, weapon.
- Dynamic `/Items/Categories` discovery remains preferred whenever available.
- When discovery fails, fallback ingestion still records raw samples and degraded notes instead of silently dropping unique categories.

## Strategy Test Result

Not a strategy-scanner change. Existing strategy behavior is unaffected.

## UI / Browser Verification

No UI change.

## Production Deployment Verification

To be recorded in the run handoff after the connected Vercel production deployment completes.

## Known Risks

- Built-in fallback categories can drift if POE2Scout changes ApiId values again.
- Live full warehouse persistence remains blocked until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.
- Hourly Vercel Cron remains blocked by the current deployed cron schedule and plan capability.

## Next Checkpoint

Continue Phase 1 by connecting real Postgres credentials, applying migrations, and verifying local/remote sync against the expanded source coverage.

## Commit Hash

Recorded by the git commit and production tag for this checkpoint.

## Git Tag

`phase-1-poe2scout-fallback-coverage-prod`
