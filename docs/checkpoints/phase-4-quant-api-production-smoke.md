# Checkpoint: phase-4-quant-api-production-smoke

## Phase

Phase 4: Long-Term Quant Signals

## Objective

Make production deployment smoke prove the quant signal and quant backtest report exports, so `/api/quant` and `/api/quant/backtest` regressions are caught after each Vercel deployment.

## Completed Work

- Added production smoke probes for `/api/quant?format=markdown&top=50`.
- Added production smoke probes for `/api/quant?format=csv&top=50`.
- Added production smoke probes for `/api/quant/backtest?format=markdown&top=20&maxWindows=4`.
- Added production smoke probes for `/api/quant/backtest?format=csv&top=20&maxWindows=4`.
- Kept each probe read-only and bounded by small `top` / `maxWindows` values.
- Added Phase verifier evidence for failed production smoke endpoints, including path, expected status, actual status, and error or content-type details.
- Updated deployment and README docs to describe quant API report exports.

## Changed Files

- `README.md`
- `docs/checkpoints/phase-4-quant-api-production-smoke.md`
- `docs/deployment.md`
- `src/lib/ingestion/phase1Verification.ts`
- `src/lib/ingestion/productionSmoke.ts`
- `tests/unit/phaseVerification.test.ts`
- `tests/unit/productionSmoke.test.ts`

## Database Migrations

None.

This checkpoint changes production verification coverage and documentation only. It does not write Postgres rows or change the quant signal calculations.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/productionSmoke.test.ts tests/unit/quantSignals.test.ts
npm.cmd --silent test -- tests/unit/productionSmoke.test.ts tests/unit/phaseVerification.test.ts tests/unit/quantSignals.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- deploy smoke --url https://pot-puce-seven.vercel.app --proxy http://127.0.0.1:7890 --format markdown
npm.cmd --silent run cli -- phase verify --include-unit-tests --production-url https://pot-puce-seven.vercel.app --proxy http://127.0.0.1:7890 --format markdown
git diff --check
git diff -- . | Select-String -Pattern 'postgres://|postgresql://|sk-[A-Za-z0-9]|xox[baprs]-|gh[pousr]_[A-Za-z0-9]|vercel_[A-Za-z0-9]|DATABASE_URL\\s*=' | Select-String -NotMatch 'Select-String -Pattern'
```

## Verification Result

- Targeted production smoke, Phase verifier, and quant tests passed: 3 files, 41 tests.
- Full test suite passed: 18 files, 181 tests.
- Typecheck passed.
- Lint passed.
- Production build passed and generated `/api/quant` and `/api/quant/backtest`.
- Production smoke passed against `https://pot-puce-seven.vercel.app`, including the four new quant report export probes.
- Phase verifier returned 15 passed, 1 warning, and 3 blocked checks.
- `git diff --check` passed with only Windows line-ending warnings.
- Changed-diff credential scan found no credential-shaped values.

## Strategy Test Result

Not a short-term strategy change. Existing strategy, benchmark, scanner, market, source, refresh, database, backtest, and quant tests passed as part of the full suite.

## Quant Test Result

- `/api/quant?format=markdown&top=50` must return `text/markdown` and include `# Quant Signals`.
- `/api/quant?format=csv&top=50` must return `text/csv` and include `asset_key`.
- `/api/quant/backtest?format=markdown&top=20&maxWindows=4` must return `text/markdown` and include `# Quant Signal Backtest`.
- `/api/quant/backtest?format=csv&top=20&maxWindows=4` must return `text/csv` and include `direction_adjusted_return`.

## UI / Browser Verification

No browser UI changed. `npm.cmd --silent run build` verified the app and API route graph compiles.

## Production Deployment Verification

The current production alias responded successfully to the expanded smoke suite before this checkpoint was committed. Rerun the same production smoke after the Vercel deployment for this commit.

## Known Risks

- Quant reports remain cache-backed until `DATABASE_URL` and quant persistence are configured.
- Phase 1 remains blocked on `DATABASE_URL`, remote sync, and local sync.
- A transient production smoke failure can still occur due to network or cold-start behavior, but Phase verifier now reports the failing endpoint details.

## Next Checkpoint

Deploy this production smoke coverage update, then verify the connected Vercel deployment and continue with another cache-backed Phase 2/3/4 improvement while database credentials remain unavailable.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-4-quant-api-production-smoke-prod`
