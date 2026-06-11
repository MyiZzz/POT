# Checkpoint: phase-3-source-spread-delta

## Phase

Phase 3: Market Browser Optimization

## Objective

Add richer source-disagreement evidence to asset detail pages so the market browser shows selected-unit source spread and per-source deltas instead of only listing raw source prices.

## Completed Work

- Added shared source spread helpers for selected Exalted / Divine / Chaos units.
- Asset detail status metrics now include selected-unit source spread percentage.
- Source comparison panel now shows the low and high source quote for the selected unit.
- Source comparison table now includes a Delta column with each source's selected-unit distance from the low quote.
- Missing selected-unit source quotes render as `n/a` instead of being included in spread math.
- Increased compact table minimum width so the extra source comparison column remains readable.
- Stabilized CLI integration tests on Windows by aligning Vitest test timeout with the existing 30 second child-process timeout.

## Changed Files

- `docs/checkpoints/phase-3-source-spread-delta.md`
- `src/app/globals.css`
- `src/app/market/[assetId]/page.tsx`
- `src/lib/market/browser.ts`
- `tests/unit/cli.test.ts`
- `tests/unit/marketBrowser.test.ts`

## Runtime Data Updated

No runtime market data was intentionally changed by this checkpoint.

## Database Migrations

None.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/marketBrowser.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent test -- tests/unit/cli.test.ts
npm.cmd --silent test
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent run build
git diff --check
```

The first full test run failed because `tests/unit/cli.test.ts` exceeded Vitest's default 5 second timeout while the CLI child process itself still had a 30 second timeout. The test now uses a 30 second Vitest timeout for those CLI integration cases, and the full suite passes.

## Verification Result

- Targeted market browser tests passed: 1 file, 8 tests.
- CLI test file passed: 1 file, 2 tests.
- Full unit suite passed: 16 files, 156 tests.
- Typecheck passed.
- Lint passed.
- Production build passed.
- `git diff --check` passed.
- Secret scan found only documented environment variable names and placeholders.

## UI / Browser Verification

Local production server verification used:

```bash
npm.cmd run start -- -p 3017
```

with `POE2ARB_STORAGE=file`.

HTTP verification result:

```json
{
  "assetKey": "poe2scout:divine",
  "sourceCount": 2,
  "pageStatus": 200,
  "hasSourceSpreadMetric": true,
  "hasSourceComparisonSummary": true,
  "hasDeltaColumn": true,
  "hasFromLowLabel": true,
  "hasHighLabel": true
}
```

## Known Risks

- Source spread is a disagreement signal, not an automatic opportunity ranking. The strategy engine still applies liquidity, fee, persistence, and freshness filters before promotion.
- Source spread only uses sources with a positive selected-unit quote. Missing Divine or Chaos values are excluded and shown as `n/a`.
- Phase 1 production readiness remains blocked by external requirements: `DATABASE_URL`, remote/local sync configuration, and hourly Vercel cron plan support.

## Next Checkpoint

Continue Phase 3 by adding category-level movers or by expanding the market browser API to expose source-spread evidence for list-level sorting/filtering.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-3-source-spread-delta-prod`
