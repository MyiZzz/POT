# Checkpoint: phase-4-quant-signal-foundation

## Phase

Phase 4: Long-term quant signal engine.

## Objective

Add the first explainable quant signal foundation so POT can surface Watch, Accumulate Candidate, Avoid / Distribution Risk, and Experimental market labels from available market history.

## Completed Work

- Added quant signal families for trend/momentum, mean reversion, volume expansion, relative strength, volatility compression/breakout, season phase, and cross-source disagreement.
- Added deterministic signal labels, scores, confidence, horizons, metrics, and human-readable reasons.
- Added `GET /api/quant` with `top` and `category` query support.
- Added `/quant` UI with compact signal, family, and label tables.
- Added `npm run cli -- quant scan --top 120 --format markdown|json|csv`.
- Added Markdown and CSV quant report renderers.
- Updated app navigation, README, and architecture docs.
- Added unit tests for required signal families, labels, explainable reasons, top-slice family representatives, score bounds, and report rendering.

## Changed Files

- `README.md`
- `docs/architecture.md`
- `src/app/api/quant/route.ts`
- `src/app/quant/page.tsx`
- `src/cli/index.ts`
- `src/components/AppChrome.tsx`
- `src/lib/quant/signals.ts`
- `src/lib/reports/markdown.ts`
- `src/lib/reports/quantCsv.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

None.

## Commands Run

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run cli -- quant scan --top 20 --format json
npm run cli -- quant scan --top 5 --format csv
git diff --check
```

Also ran a changed-file sensitive-word scan. Matches were existing documented placeholder names such as `DATABASE_URL` / `POE2ARB_REFRESH_SECRET` and a local variable named `token`; no actual secret values were found.

## Verification Result

- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm test`: passed, 7 files and 27 tests.
- `npm run build`: passed and generated `/quant` and `/api/quant`.
- `quant scan --top 20 --format json`: passed and returned all seven signal families.
- `quant scan --top 5 --format csv`: passed and returned CSV output.
- `git diff --check`: passed.

## Strategy Test Result

Existing strategy and backtest tests passed as part of the full test suite. This checkpoint adds quant signals only and does not change strategy ranking.

## UI / Browser Verification

`npm run build` passed for `/quant` and `/api/quant`. Production smoke verification should be run after deployment.

## Known Risks

- Signals use the available cache/fixture history until Cloud Postgres history is configured.
- Full Phase 4 is not complete: long-term signal backtesting, historical signal performance, and dashboard-level historical behavior are still pending.
- Some signal scores can saturate at 100 with the currently short history window; this is acceptable for the foundation but should be recalibrated against Postgres history.
- Cross-source disagreement remains limited when only one source estimate is available.
- Cloud Postgres remains unverified until `DATABASE_URL` is configured in local and Vercel environments.

## Next Checkpoint

Add quant signal backtesting and persist `quant_signal_runs` / `quant_signals` once Cloud Postgres is available, or continue with `/sources` and dashboard consolidation if credentials remain blocked.

## Commit Hash

Implementation commit: `8c5750f0441b000f57c1135c61a0ada9d91fe439`

## Git Tag

`phase-4-quant-signal-foundation`
