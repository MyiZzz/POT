# Checkpoint: phase-2-strategy-family-filter

## Phase

Phase 2: short-term arbitrage engine output quality.

## Objective

Let scanner users and API consumers separate baseline strategies from experimental strategy candidates without relying on individual strategy type filters.

## Completed Work

- Added a `family` scanner filter with `all`, `baseline`, and `experimental` values.
- Parsed `family` from scanner/API query params, with `label` accepted as a compatibility alias.
- Applied the family filter in the shared scanner filtering function used by the API and UI.
- Added a family selector to the scanner filter bar.
- Displayed each strategy family label in scanner result rows beside strategy type and source ids.
- Documented the new `family` API query parameter.
- Added unit coverage for family filter parsing, baseline API filtering, and experimental-vs-baseline scanner filtering.

## Changed Files

- `README.md`
- `docs/checkpoints/phase-2-strategy-family-filter.md`
- `src/components/StrategyTable.tsx`
- `src/lib/i18n.ts`
- `src/lib/strategies/strategyFilters.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

None.

This checkpoint only changes scanner filtering, API query parsing, and UI controls.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/strategies.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- scan --dry-run --top 5 --format markdown
npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes
npm.cmd exec --package vercel@54.9.1 -- vercel inspect https://pot-puce-seven.vercel.app
```

## Verification Result

- Strategy tests passed: 1 file, 24 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 22 files, 214 tests.
- Production build passed and generated the expected app/API route graph.
- CLI strategy scan Markdown emitted the `family` column and baseline labels.
- Strategy API JSON test now verifies `family=baseline` filters only baseline candidates.
- Strategy filter unit test now verifies experimental candidates can be isolated from baseline candidates.

## Data Verification

- Family filtering uses the `strategy.familyLabel` value already present on every strategy candidate.
- The change does not alter strategy generation, ranking, ROI, wear, fill-risk, volume, or source data.
- Experimental strategies remain generated but can now be isolated from baseline candidates in scanner consumers.

## UI / Browser Verification

- Build verification passed for the scanner UI.
- Route-level tests covered scanner API filtering.
- Local browser fetch was not repeated in this checkpoint because the previous local Next HTTP preview attempts timed out on this machine; no browser-only code path was introduced beyond the scanner form control and row label.

## Production Deployment Verification

- Pushed `main` to GitHub with implementation commit `8f9e6e0`.
- Pushed tag `phase-2-strategy-family-filter-prod`.
- Manual Vercel production deployment for `8f9e6e0` did not start:
  - command: `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
  - result: `Your Team exceeded our fair use limits and has been blocked.`
  - Vercel help URL: `http://vercel.link/fair-use`
- Production alias inspection still points to the older deployment:
  - alias: `https://pot-puce-seven.vercel.app`
  - deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - deployment URL: `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
  - created: `Fri Jun 12 2026 22:58:02 GMT+0800`
- The connected Vercel production deployment has not been updated to `8f9e6e0` because of the account/team fair-use block.

## Known Risks

- Scanner URLs with `family=experimental` may legitimately show no candidates if the current market state has no experimental routes passing other filters.
- Vercel deployment may remain externally blocked by the current team/account fair-use state.

## Next Checkpoint

Continue Phase 2 output hardening by adding an explicit baseline-vs-experimental comparison summary to scanner reports.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-2-strategy-family-filter-prod`
