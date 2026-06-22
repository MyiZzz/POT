# Checkpoint: phase-2-source-quality-detail-ux

## Phase

Phase 2: Short-Term Arbitrage Engine

## Objective

Surface source-quality evidence in scanner summaries, strategy details, and Markdown exports so source disagreement is visible after filtering, not only available as a hidden strategy field or threshold.

## Completed Work

- Added scanner family-level `averageSourceDisagreement`.
- Added scanner family-level `sourceDisagreementProfile`.
- Added source disagreement to the scanner family comparison strip.
- Added source disagreement to scanner strategy table rows.
- Added source disagreement to the strategy detail KPI grid.
- Added benchmark-family source disagreement average and profile evidence to the strategy detail panel.
- Added `avg_source_disagreement` to strategy Markdown family comparison exports.
- Added source disagreement profile lines to strategy Markdown research notes.
- Added strategy detail Markdown benchmark-family source disagreement evidence.
- Added regression coverage for scanner family summaries and strategy Markdown output.

## Changed Files

- `src/lib/strategies/familyComparison.ts`
- `src/components/StrategyTable.tsx`
- `src/components/StrategyDetail.tsx`
- `src/lib/reports/markdown.ts`
- `tests/unit/strategies.test.ts`
- `docs/checkpoints/phase-2-source-quality-detail-ux.md`

## Database Migrations

None.

## Commands Run

```bash
npm.cmd test -- tests/unit/strategies.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- scan --dry-run --top 5 --min-roi 0.03 --min-liquidity 10 --format markdown
npm.cmd --silent run cli -- scan --dry-run --top 5 --min-roi 0.03 --min-liquidity 10 --max-source-disagreement 0.2 --format json
git diff --check
git diff -- . ':!package-lock.json' | Select-String -Pattern 'DATABASE_URL|VERCEL_TOKEN|VERCEL_ORG_ID|VERCEL_PROJECT_ID|CRON_SECRET|SECRET|PASSWORD|TOKEN|postgres://|postgresql://' -CaseSensitive:$false
git ls-files .env.local .env .vercel node_modules .next
```

## Verification Result

- Focused strategy suite passed: 1 file, 25 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `eslint . --max-warnings=0`.
- Full test suite passed: 33 files, 400 tests.
- Production build passed and generated all current app and API routes.
- CLI Markdown scan includes `avg_source_disagreement`, `source disagreement profile`, and `source_disagreement`.
- CLI JSON scan with `--max-source-disagreement 0.2` returned candidates and retained the source-disagreement filter payload.
- `git diff --check` passed.
- Secret keyword scan over the diff returned no matches.
- `.env.local`, `.env`, `.vercel`, `node_modules`, and `.next` are not tracked by git.

## Strategy Test Result

- Scanner family summaries now expose average source disagreement.
- Scanner family summaries now include a readable source-disagreement profile.
- Strategy Markdown exports include average source disagreement in the family comparison table.
- Strategy Markdown research notes include source disagreement profile lines.
- Existing benchmark tests continue to cover type-level source disagreement evidence.

## UI/Browser Verification

- Production build verified scanner and strategy detail routes compile with the new source-quality detail metrics.
- No live browser screenshot was run in this checkpoint because the UI change is a compact metric/profile display and was verified through typechecking, tests, and production build output.

## Known Risks

- Source disagreement remains a proxy based on currently available source observations; manual quote validation is still required before acting on a route.
- The scanner currently displays the short label `Source` for table density; full profile text is available in family hover text, details, and Markdown exports.
- Production deployment remains blocked by missing GitHub/Vercel deploy secrets: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID`.
- Runtime production status still depends on a configured production origin through `POT_PRODUCTION_URL` or `REFRESH_URL`.

## Next Checkpoint

Continue Phase 2/3 scanner and strategy-detail UX, or return to Phase 1 deployment readiness once Vercel deploy secrets are configured.

## Commit Hash

Code checkpoint commit: `ccb61287d8df3e0d0ff9b9ea72ab0d311df1c11c`

## Git Tag

`phase-2-source-quality-detail-ux`
