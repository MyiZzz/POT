# Checkpoint: phase-2-strategy-csv-evidence

## Phase

Phase 2: short-term arbitrage engine output quality.

## Objective

Make strategy scan CSV exports carry the Phase 2 economics and risk evidence that already exists in strategy objects and Markdown reports.

## Completed Work

- Added gross ROI, expected next-hour net ROI, fill probability, capital, gross profit, and wear breakdown columns to strategy CSV exports.
- Added source id, risk reason, and abort condition columns for spreadsheet review.
- Kept existing CSV columns in place and appended additional evidence so current consumers keep working.
- Updated README CLI documentation for the richer strategy scan CSV output.
- Added unit coverage through the strategy API CSV export.

## Changed Files

- `README.md`
- `docs/checkpoints/phase-2-strategy-csv-evidence.md`
- `src/lib/reports/csv.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

None.

This checkpoint only changes read-only CSV reporting.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/strategies.test.ts
npm.cmd --silent run cli -- scan --dry-run --top 3 --format csv
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes
```

## Verification Result

- Strategy tests passed: 1 file, 24 tests.
- CLI strategy scan CSV emitted the new evidence columns, including `gross_roi`, `expected_next_hour_net_roi`, `fill_probability`, `total_wear_ex`, `source_disagreement_wear_ex`, `source_ids`, `risk_reasons`, and `abort_conditions`.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 22 files, 214 tests.
- Production build passed and generated the expected app/API route graph.
- GitHub push succeeded for implementation commit `83500f8`.
- Manual Vercel production deploy failed because the team is blocked by Vercel fair-use limits.

## Data Verification

- CSV export remains read-only.
- The export uses already-computed strategy evidence; it does not change strategy ranking or scanning logic.

## Strategy Test Result

- Strategy API CSV test now locks the richer Phase 2 evidence columns.
- Existing strategy playbook, wear, route, benchmark, and API tests remain part of the targeted strategy test run.

## UI / Browser Verification

No browser UI changed. Build verification is still required before deployment.

## Production Deployment Verification

- Pushed `main` to GitHub with implementation commit `83500f8`.
- Pushed tag `phase-2-strategy-csv-evidence-prod`.
- Manual Vercel production deployment for `83500f8` did not start:
  - command: `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
  - result: `Your Team exceeded our fair use limits and has been blocked.`
  - Vercel help URL: `http://vercel.link/fair-use`
- The connected Vercel production deployment has not been updated to `83500f8` because of the account/team fair-use block.

## Known Risks

- Downstream spreadsheet imports may see additional columns after the existing base columns.
- Vercel deployment remains externally blocked by the current team/account fair-use state.
- Phase 1 still requires production `DATABASE_URL`, migrations, remote sync, and local sync after Vercel availability is restored.

## Next Checkpoint

Continue Phase 2 output hardening by verifying API/CSV consumers for strategy family benchmarks and scanner filters, while separately resolving the Vercel fair-use block.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-2-strategy-csv-evidence-prod`
