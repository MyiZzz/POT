# Checkpoint: phase-2-scanner-cli-filters

## Phase

Phase 2: short-term scanner CLI parity.

## Objective

Make the first-class CLI scanner support the same strategy filter surface used by the scanner API/UI so command-line research can narrow strategy output by ROI, liquidity, risk, type, family, source, and freshness.

## Completed Work

- Added scanner filter parsing to `npm run cli -- scan`.
- Reused the shared scanner filter helpers for `--risk`, `--type`, `--family`, `--source`, and `--freshness`.
- Preserved legacy CLI defaults for `--min-roi 0.05` and `--min-liquidity 15`.
- Added `--pool` support so post-scan filters can draw from a broader candidate set before applying `--top`.
- Added JSON scan metadata: `filters`, `candidateCount`, `filteredCount`, `top`, and `pool`.
- Added Markdown scan metadata while keeping CSV output as plain strategy CSV.
- Saved and persisted the filtered strategy set so CLI output, latest strategy cache, and optional Postgres persistence stay aligned.
- Updated CLI usage text to document the scanner filter surface.
- Added command-boundary CLI regression tests for filtered strategy scan JSON output.

## Changed Files

- `docs/checkpoints/phase-2-scanner-cli-filters.md`
- `src/cli/index.ts`
- `tests/unit/cli.test.ts`

## Database Migrations

None.

This checkpoint only changes CLI argument handling, CLI output metadata, and tests.

## Commands Run

```bash
npm.cmd --silent run cli -- scan --family experimental --type quadrilateral --min-roi 0.02 --min-liquidity 10 --top 5 --format json
npm.cmd --silent run cli -- scan --top 3 --format csv
npm.cmd --silent run cli -- scan --family baseline --type cross_currency_flip --source poe2scout --min-roi 0.02 --min-liquidity 10 --top 5 --format json
npm.cmd --silent test -- tests/unit/cli.test.ts tests/unit/strategies.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent test
npm.cmd --silent run lint
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
```

## Verification Result

- Filtered scanner CLI JSON probe passed and returned filter metadata with `candidateCount: 72`, `filteredCount: 5`, `top: 5`, and `pool: 250`.
- Filtered scanner CLI rows all used `type=cross_currency_flip`, `familyLabel=baseline`, and included `sourceId=poe2scout`.
- Plain scanner CSV probe remained pure CSV with no prepended metadata.
- Targeted CLI and strategy tests passed: 2 files, 34 tests.
- Typecheck passed.
- Full unit suite passed: 22 files, 228 tests.
- Lint passed.
- Production build passed and generated `/api/strategies`.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because local cache freshness, remote sync, local sync, and protected cron readiness remain blocked or stale.
  - blocked requirements remain `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and `CRON_SECRET or POE2ARB_REFRESH_SECRET`.
  - bounded Phase 1 unit suite passed: 11 files, 159 tests.

## Data Verification

- No Postgres rows were written.
- `npm run cli -- scan` updated the local latest-strategies file as the command already did before this checkpoint.
- Quant and ingestion storage behavior was unchanged.

## Strategy Test Result

- Strategy filter helpers are now exercised at the CLI boundary.
- The scanner command can produce filtered strategy research sets without changing the underlying strategy ranking algorithms.
- No strategy math, graph search, playbook, fee/wear, liquidity, or prediction formulas changed.

## UI / Browser Verification

Not applicable for this checkpoint.

The change is CLI-only. Production build verification covered the route graph and confirmed the scanner API routes still compile.

## Production Deployment Verification

Pending implementation commit, tag, push, and Vercel production deploy attempt.

## Known Risks

- Unknown scanner filter values intentionally fall back to shared defaults, matching the scanner API parser behavior.
- Production deployment remains dependent on the connected Vercel account accepting a new deploy.
- `phase verify` remains operationally blocked until production and local warehouse credentials plus protected cron secrets are configured.

## Next Checkpoint

Continue Phase 2 scanner parity by auditing the strategy detail/API outputs for any remaining playbook, filter, or benchmark evidence gaps.

## Commit Hash

Pending.

## Git Tag

Pending.
