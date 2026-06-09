# Checkpoint: phase-4-season-phase-demand

## Phase

Phase 4: Quant Signals and Research Labels

## Objective

Improve Season Phase signal coverage so live Omen assets categorized under `ritual` are treated as season-demand assets, matching the goal requirement to cover Omen and perfect currency demand rather than relying only on broad category names.

## Completed Work

- Added explicit season-demand driver classification for Omen/Ritual, runes, essences/perfect currency, base currency, fragments/breach, catalyst/delirium, gem demand, and high-end uniques.
- Changed `season_phase` metrics to include `demandDriver` alongside the existing `seasonSensitive` and `momentum` values.
- Updated explainable reasons to name the matched demand driver instead of only saying the category is sensitive.
- Added a unit test proving an `Omen of Abyssal Echoes` snapshot with category `ritual` produces a `season_phase` signal with `demandDriver: omen_ritual`, `seasonSensitive: 1`, and `Watch` label.

## Changed Files

- `src/lib/quant/signals.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

No new migration. This checkpoint changes in-memory signal classification only.

## Commands Run

```bash
npm.cmd test -- tests/unit/quantSignals.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- quant scan --top 30 --format json
npm.cmd --silent run cli -- quant backtest --top 20 --horizon-hours 1 --format json
npm.cmd --silent run cli -- data audit --remote --local --format json
git diff --check
git diff -U0 | Select-String -Pattern 'DATABASE_URL|POT_LOCAL_DATABASE_URL|CRON_SECRET|VERCEL|TOKEN|SECRET|PASSWORD|PRIVATE KEY|BEGIN RSA|BEGIN OPENSSH' -CaseSensitive
```

## Verification Result

- Target quant signal test passed: 1 file, 10 tests.
- Full test suite passed: 8 files, 63 tests.
- Typecheck passed.
- Lint passed with `--max-warnings=0`.
- Production build passed with all current app and API routes generated, including `/api/quant` and `/quant`.
- `git diff --check` passed.
- Changed-diff credential scan found no credential-shaped values.

## Quant Verification

- `quant scan --top 30 --format json` returned 30 signals with all 7 required families represented.
- The scan output included `demandDriver` in `season_phase` metrics; a high-end unique season representative reported `demandDriver: high_end_unique`.
- `quant backtest --top 20 --horizon-hours 1 --format json` evaluated 140 signals across 7 windows.
- Backtest headline metrics: `winRate: 0.6214`, `averageReturn: 0.0525`, `medianReturn: 0.0376`, `maxDrawdown: 0.0669`, `turnover: 0.525`, `liquidityImpactProxy: 0.1103`, `falsePositiveRateProxy: 0.3786`.
- Season Phase backtest slice: `count: 8`, `winRate: 0.625`, `averageReturn: 0.0407`, `falsePositiveRateProxy: 0.375`.

## Data Verification

- `data audit --remote --local --format json` reported local cache counts: 1079 assets, 1079 market snapshots, 1400 exchange pairs, 7519 item history rows, 7519 daily market stats, 30 raw samples, latest snapshot hour `2026-06-09T08:00:00.000Z`.
- Source statuses remained `poe2scout: ok`, `poe_ninja: degraded`, `poe2db: ok`.
- Remote and local warehouse comparisons remain `not_configured` because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.

## UI / Browser Verification

No UI files changed. `npm.cmd run build` verified that the Quant page and API route still compile and are included in the production route manifest.

## Known Risks

- This is rule-based demand classification. It improves traceability for known season-sensitive groups, but still needs persisted league history and later calibration before it can be treated as a stronger model.
- Top-N signal output may choose a different Season Phase representative depending on live cache state; the targeted unit test locks the Omen/Ritual behavior directly.
- Live cloud Postgres verification remains blocked until `DATABASE_URL` is configured.
- `poe.ninja` remains degraded with current public endpoint behavior; POE2Scout remains the primary source.

## Next Checkpoint

Continue Phase 4 by broadening signal calibration and report surfacing, or return to Phase 1 once cloud Postgres credentials are available and run migrations plus real local/remote snapshot hash comparison.

## Commit Hash

`a350b7cc6832b38caff7be0b6cafdfc19c0338c7`

## Git Tag

`phase-4-season-phase-demand`
