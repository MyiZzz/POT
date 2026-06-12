# Checkpoint: phase-2-strategy-asset-icons

## Phase

Phase 2: short-term arbitrage engine output quality.

## Objective

Expose involved asset icon URLs on strategy outputs wherever source data provides them, so scanner details and exported strategy reports can identify route assets visually.

## Completed Work

- Added optional icon metadata to `StrategyStep` and `SourceRef`.
- Propagated POE2Scout/fixture asset icons through recipe, cross-source, and graph route strategy candidates.
- Backfilled graph route edge icons from market snapshots when exchange edges do not carry icon URLs directly.
- Added route step icon URL and source ref icon URL columns to strategy Markdown.
- Appended `asset_icon_urls` to strategy CSV exports.
- Rendered route/source asset icons in the strategy detail panel using the existing market asset icon styling.
- Reused `strategy.familyLabel` in strategy scan persistence so stored labels match scanner output labels.
- Updated unit coverage for API JSON, Markdown, CSV, and dry-run strategy icon metadata.

## Changed Files

- `README.md`
- `docs/checkpoints/phase-2-strategy-asset-icons.md`
- `src/app/globals.css`
- `src/components/StrategyDetail.tsx`
- `src/lib/db/researchStore.ts`
- `src/lib/reports/csv.ts`
- `src/lib/reports/markdown.ts`
- `src/lib/strategies/crossCurrencyFlip.ts`
- `src/lib/strategies/graph/executionPlan.ts`
- `src/lib/strategies/recipe3to1.ts`
- `src/lib/strategies/triangularArbitrage.ts`
- `src/lib/types.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

None.

This checkpoint only changes read-only strategy payload metadata, report exports, and UI rendering.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/strategies.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- scan --dry-run --top 3 --format csv
npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes
npm.cmd exec --package vercel@54.9.1 -- vercel inspect https://pot-puce-seven.vercel.app
```

## Verification Result

- Strategy tests passed: 1 file, 24 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 22 files, 214 tests.
- Production build passed and generated the expected app/API route graph.
- CLI strategy scan CSV emitted the appended `asset_icon_urls` column with live `https://web.poecdn.com/` asset icon URLs.
- Strategy API JSON test now verifies route/source icon metadata is present when available.
- Strategy Markdown test now verifies route step icon columns and source ref icon columns.

## Data Verification

- Strategy icon URLs come from existing market snapshots or exchange edge metadata.
- Missing upstream icons remain optional and do not reject strategy candidates.
- The change does not alter ranking, ROI, wear, fill-risk, volume, or route search behavior.

## UI / Browser Verification

- `npm.cmd --silent run build` passed and verified the Next.js app/API route graph.
- Local dev preview on port `3000` did not start because Windows returned `EACCES: permission denied 127.0.0.1:3000`.
- Local dev preview on port `4173` reported ready, but `/api/strategies?top=1` timed out over HTTP before returning bytes.
- Local production preview on port `4174` reported ready, but `/api/strategies?top=1` also timed out over HTTP before returning bytes.
- Both local preview processes were stopped after the timeout checks.
- UI rendering is therefore verified by build/typecheck/lint and route-level tests, but not by a successful local browser/HTTP page fetch in this checkpoint.

## Production Deployment Verification

- Pushed `main` to GitHub with implementation commit `66eaa26`.
- Pushed tag `phase-2-strategy-asset-icons-prod`.
- Manual Vercel production deployment for `66eaa26` did not start:
  - command: `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
  - result: `Your Team exceeded our fair use limits and has been blocked.`
  - Vercel help URL: `http://vercel.link/fair-use`
- Production alias inspection still points to the older deployment:
  - alias: `https://pot-puce-seven.vercel.app`
  - deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - deployment URL: `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
  - created: `Fri Jun 12 2026 22:58:02 GMT+0800`
- The connected Vercel production deployment has not been updated to `66eaa26` because of the account/team fair-use block.

## Known Risks

- CSV consumers will see one appended `asset_icon_urls` column after the existing strategy scan columns.
- Some live assets may still lack upstream icon URLs; those rows remain valid with empty icon fields.
- Vercel deployment may remain externally blocked by the current team/account fair-use state.

## Next Checkpoint

Continue Phase 2 output hardening by comparing baseline and experimental candidates in scanner-facing UI/report filters.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-2-strategy-asset-icons-prod`
