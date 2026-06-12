# Checkpoint: phase-2-strategy-family-labels

## Phase

Phase 2: short-term arbitrage engine output quality.

## Objective

Make each strategy candidate expose the Phase 2 baseline or experimental label in JSON, Markdown, and CSV outputs.

## Completed Work

- Added a shared strategy family metadata module for baseline and experimental classification.
- Added `familyLabel` to every generated strategy object.
- Reused the shared family metadata in benchmark reporting so strategy candidates and benchmark families cannot drift.
- Added the family label to strategy Markdown summaries/details and appended `family_label` to strategy CSV exports.
- Updated README CLI output documentation.
- Added unit coverage for strategy object labels, API JSON labels, Markdown labels, CSV labels, and strategy detail Markdown.

## Changed Files

- `README.md`
- `docs/checkpoints/phase-2-strategy-family-labels.md`
- `src/lib/reports/csv.ts`
- `src/lib/reports/markdown.ts`
- `src/lib/strategies/benchmarks.ts`
- `src/lib/strategies/crossCurrencyFlip.ts`
- `src/lib/strategies/familyMeta.ts`
- `src/lib/strategies/recipe3to1.ts`
- `src/lib/strategies/triangularArbitrage.ts`
- `src/lib/types.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

None.

This checkpoint only changes read-only strategy metadata and reporting.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/strategies.test.ts
npm.cmd --silent run cli -- scan --dry-run --top 3 --format csv
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes
npm.cmd exec --package vercel@54.9.1 -- vercel inspect https://pot-puce-seven.vercel.app
```

## Verification Result

- Strategy tests passed: 1 file, 24 tests.
- Strategy API JSON now returns a `familyLabel` matching the strategy type classification.
- CLI strategy scan CSV emitted the appended `family_label` column with baseline values for the top fixture candidates.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 22 files, 214 tests.
- Production build passed and generated the expected app/API route graph.

## Data Verification

- Strategy family labels are derived from strategy type only.
- Baseline strategies are `recipe_3_to_1`, `cross_currency_flip`, and `triangular`.
- Experimental strategies are `quadrilateral` and `multi_hop`.
- The change does not alter ranking, ROI, wear, fill-risk, or strategy filters.

## Production Deployment Verification

- Pushed `main` to GitHub with implementation commit `800f04b`.
- Pushed tag `phase-2-strategy-family-labels-prod`.
- Manual Vercel production deployment for `800f04b` did not start:
  - command: `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
  - result: `Your Team exceeded our fair use limits and has been blocked.`
  - Vercel help URL: `http://vercel.link/fair-use`
- Production alias inspection still points to the older deployment:
  - alias: `https://pot-puce-seven.vercel.app`
  - deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - deployment URL: `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
  - created: `Fri Jun 12 2026 22:58:02 GMT+0800`
- The connected Vercel production deployment has not been updated to `800f04b` because of the account/team fair-use block.

## Known Risks

- CSV consumers will see one appended `family_label` column after the existing strategy scan columns.
- Vercel deployment may remain externally blocked by the current team/account fair-use state.

## Next Checkpoint

Continue Phase 2 output hardening by comparing baseline and experimental candidates in scanner-facing UI/report filters.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-2-strategy-family-labels-prod`
