# Checkpoint: phase-2-family-comparison-summary

## Phase

Phase 2: short-term arbitrage engine output quality.

## Objective

Make baseline-vs-experimental scanner comparison explicit in the UI, Markdown export, and read-only strategy API so experimental candidates are reviewed beside baseline candidates instead of being inferred from individual strategy rows.

## Completed Work

- Added a shared strategy family comparison summary for baseline and experimental candidates.
- Added Family Comparison output to strategy scan Markdown with candidate counts, median/max ROI, average wear, fill probability, liquidity, prediction, high-risk share, and best candidate.
- Added candidate-pool and filtered-list family summaries to `GET /api/strategies` JSON.
- Added filtered baseline/experimental counts to strategy scan Markdown API headers.
- Added a scanner UI comparison strip showing each family count, median ROI, fill probability, and high-risk share for the current filters.
- Documented the new scanner Markdown/JSON family summary behavior.
- Added unit coverage for family summary aggregation, Markdown output, and API JSON fields.

## Changed Files

- `README.md`
- `docs/checkpoints/phase-2-family-comparison-summary.md`
- `src/app/api/strategies/route.ts`
- `src/app/globals.css`
- `src/components/StrategyTable.tsx`
- `src/lib/reports/markdown.ts`
- `src/lib/strategies/familyComparison.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

None.

This checkpoint only changes scanner presentation, exports, and read-only API response metadata.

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

- Strategy tests passed: 1 file, 25 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 22 files, 215 tests.
- Production build passed and generated the expected app/API route graph.
- CLI strategy scan Markdown emitted the `# Family Comparison` section and family comparison table.
- Strategy API JSON tests verify `candidateFamilySummary` and `filteredFamilySummary` counts match the candidate pool and filtered result list.
- Baseline-only API filtering now verifies the filtered family summary has zero experimental candidates.

## Data Verification

- The summary uses existing `strategy.familyLabel` values and does not change strategy generation, ranking, ROI, wear, fill-risk, volume, or source data.
- Fixture tests cover mixed baseline and experimental strategy lists.
- Current live-cache CLI top 5 was all baseline, which is a valid filtered ranking outcome; the summary still reports experimental as zero instead of hiding the family comparison.

## UI / Browser Verification

- Build verification passed for the scanner UI.
- Route-level tests covered scanner API summary output.
- Local browser preview was not repeated in this checkpoint because previous local Next HTTP preview attempts timed out on this machine; this change adds a small rendered summary strip driven by already-tested scanner data.

## Production Deployment Verification

- Pushed `main` to GitHub with implementation commit `26d14b7`.
- Pushed tag `phase-2-family-comparison-summary-prod`.
- Manual Vercel production deployment for `26d14b7` did not start:
  - command: `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
  - result: `Your Team exceeded our fair use limits and has been blocked.`
  - Vercel help URL: `http://vercel.link/fair-use`
- Production alias inspection still points to the older deployment:
  - alias: `https://pot-puce-seven.vercel.app`
  - deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - deployment URL: `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
  - created: `Fri Jun 12 2026 22:58:02 GMT+0800`
- The connected Vercel production deployment has not been updated to `26d14b7` because of the account/team fair-use block.

## Known Risks

- Scanner top-N views can legitimately show zero experimental candidates when baseline candidates dominate the filtered ranking.
- Vercel deployment may remain externally blocked by the current team/account fair-use state.

## Next Checkpoint

Continue Phase 2 output hardening by tightening comparison evidence where experimental candidates need promotion or rejection decisions.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-2-family-comparison-summary-prod`
