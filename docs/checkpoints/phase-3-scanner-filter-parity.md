# Phase 3 Scanner Filter Parity

- checkpoint name: phase-3-scanner-filter-parity
- phase: Phase 3 - Market Browser And Historical Charts
- objective: Keep the scanner page candidate pool aligned with the strategy API when filters, pool size, and graph caps are supplied.
- commit hash: 44ad605db06f42c5654c995be253d726822934ee
- git tag: phase-3-scanner-filter-parity

## Completed Work

- Changed `/scanner` to generate its dry-run candidate pool from parsed scanner filters instead of fixed `top: 20`, `minRoi: 0.03`, and `minLiquidity: 10`.
- Matched the API generation behavior for relaxed ROI, liquidity, spread persistence, source disagreement, graph cap, top, and pool parameters.
- Removed the scanner page branch that could prefer cached latest strategies over the currently requested filter scope.
- Preserved `top` and `pool` through scanner form submits, CSV/Markdown export links, preview links, and strategy detail links.
- Added regression coverage for scanner page dry-run options and scanner table query propagation.

## Changed Files

- `src/app/scanner/page.tsx`
- `src/components/StrategyTable.tsx`
- `tests/unit/scannerPage.test.ts`
- `tests/unit/strategyTable.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/scannerPage.test.ts
npm.cmd test -- tests/unit/scannerPage.test.ts tests/unit/strategyTable.test.ts
npm.cmd test -- tests/unit/scannerPage.test.ts tests/unit/strategyTable.test.ts tests/unit/strategies.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -U0 -- src/app/scanner/page.tsx src/components/StrategyTable.tsx tests/unit/scannerPage.test.ts tests/unit/strategyTable.test.ts | Select-String -Pattern "VERCEL_TOKEN|DATABASE_URL|POT_LOCAL_DATABASE_URL|password|secret|api[_-]?key|token|postgres://" -CaseSensitive:$false
npm.cmd run --silent cli -- phase verify --local-only --format json
```

## Verification Result

- Focused scanner page test: 1 file passed, 2 tests passed.
- Focused scanner/table tests: 2 files passed, 3 tests passed.
- Scanner/API related tests: 3 files passed, 42 tests passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 511 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan on this diff: no matches.
- `phase verify --local-only`: `ok: false`, 26 pass, 1 warning, 1 blocked.

## Local Phase Verify Notes

- `local_runtime_readiness`: warning, Docker CLI and Docker Compose are not available on this machine.
- `local_sync_audit`: blocked, `POT_LOCAL_DATABASE_URL` is not configured.
- Cache freshness: fresh.
- Local latest snapshot hour reported by the verifier: `2026-06-26T07:00:00.000Z`.

## Browser Verification

- `/scanner` now uses relaxed URL filters such as `minRoiPct=1`, `minLiquidityScore=4`, `minSpreadPersistencePct=25`, `maxSourceDisagreementPct=40`, `top=30`, and `pool=80` for dry-run candidate generation.
- Scanner export, preview, and detail links retain `top` and `pool`, so API exports use the same candidate-pool scope as the rendered page.
- UI rendering was covered through React static markup tests; no live browser run was needed for this non-visual logic change.

## Known Risks

- Users changing filters client-side still need to submit the scanner form before the server regenerates a wider candidate pool; this matches the existing form-driven scanner model.
- Local warehouse verification remains blocked until Docker and `POT_LOCAL_DATABASE_URL` are configured.
- Vercel deployment configuration remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; likely next candidates are quant persistence provenance or persisted backtest filter ordering.
