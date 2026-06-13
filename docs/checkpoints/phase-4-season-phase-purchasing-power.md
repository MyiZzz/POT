# Checkpoint: phase-4-season-phase-purchasing-power

## Phase

Phase 4: Long-term quant signal engine.

## Objective

Strengthen the `season_phase` quant signal so it reflects observed league phase and base-currency purchasing-power movement, not only category demand tags.

## Completed Work

- Added observed market age inference from snapshot capture times and available price history.
- Classified season context as `early`, `mid`, or `late` from the observed market age.
- Added season-phase demand bias by demand driver:
  - base currency,
  - gems,
  - runes,
  - essence/perfect currency,
  - omen/ritual,
  - fragment/breach,
  - catalyst/delirium,
  - high-end uniques.
- Compared asset momentum against the selected base-currency benchmark momentum.
- Added `season_phase` metrics:
  - `seasonPhase`,
  - `observedAgeHours`,
  - `phaseBias`,
  - `baseCurrencyBenchmark`,
  - `baseCurrencyMomentum`,
  - `purchasingPowerMomentum`.
- Updated season-phase reasons to explain observed phase and purchasing-power movement.
- Kept the public `QuantSignal` shape unchanged.
- Added regression tests for:
  - ritual omen season-phase context and purchasing-power metrics,
  - late-phase high-end unique promotion when purchasing-power momentum is strong.

## Changed Files

- `docs/checkpoints/phase-4-season-phase-purchasing-power.md`
- `src/lib/quant/signals.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

None.

This is a read-only quant signal calculation improvement. It does not write Postgres rows or alter schemas.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/quantSignals.test.ts
npm.cmd run typecheck
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- data refresh
npm.cmd run cli -- deploy smoke --url http://127.0.0.1:49191 --concurrency 1 --retry-count 1 --retry-delay-ms 250
```

## Verification Result

- Focused quant signal tests passed: 1 file, 24 tests.
- Typecheck passed.
- Full unit suite passed: 29 files, 256 tests.
- Lint passed with zero warnings.
- Production build passed.
- `phase verify --include-unit-tests` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials.
  - passed checks: `15`.
  - warnings: `0`.
  - blocked checks: `3`.
  - dry-run evidence included `1134` assets, `1134` market snapshots, `3320` exchange pairs, and `29` raw samples.
  - bounded Phase 1 unit suite passed: 11 files, 168 tests.
- Local cache was refreshed before runtime smoke to avoid a freshness timing artifact:
  - saved `1134` market snapshots, `3320` exchange edges, and `29` raw samples.

## UI / Browser Verification

- Local production server was started on port `49191` with a temporary `CRON_SECRET=local-smoke-secret`.
- Readiness polling used `/api/sources`.
- Local production `deploy smoke` returned:
  - smoke ok: `yes`.
  - phase 1 ready: `no`.
  - `/`: HTTP 200, `text/html; charset=utf-8`, pass, `2475ms`.
  - `/dashboard`: HTTP 200, `text/html; charset=utf-8`, pass, `1760ms`.
  - `/scanner`: HTTP 200, `text/html; charset=utf-8`, pass, `927ms`.
  - `/market`: HTTP 200, `text/html; charset=utf-8`, pass, `941ms`.
  - `/quant`: HTTP 200, `text/html; charset=utf-8`, pass, `3968ms`.
  - `/backtest`: HTTP 200, `text/html; charset=utf-8`, pass, `1384ms`.
  - `/sources`: HTTP 200, `text/html; charset=utf-8`, pass, `1103ms`.
  - dynamic market asset page `/market/poe2scout%3Aunique-14035`: HTTP 200, `text/html; charset=utf-8`, pass, `871ms`.
  - `POST /api/refresh`: expected 401, actual 401, pass.
  - `GET /api/cron/refresh`: expected 401, actual 401, pass.
- Phase 1 readiness is expected to remain `no` locally because `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are not configured.
- The temporary local production server was stopped after verification.

## Data Verification

- No live Postgres rows were written.
- Local data refresh updated ignored cache state only; tracked changes remained limited to the quant signal source, test, and checkpoint files.
- Season-phase signals now distinguish nominal price movement from purchasing-power movement versus the selected base-currency benchmark.

## Strategy Test Result

- No short-term strategy generation, route math, ROI formula, playbook logic, scanner ranking, or backtest trade simulation changed.
- Quant backtest behavior remains compatible with the existing signal labels and metrics.

## Production Deployment Verification

- Implementation commit `6405faabbc4854d7aab1e9274a1548ecd29a8ad3` was pushed to `origin/main`.
- Git tag `phase-4-season-phase-purchasing-power-prod` was pushed.
- Manual production deploy was attempted with:
  - `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
- Vercel rejected the deploy before creating a new production deployment:
  - `Error: Your Team exceeded our fair use limits and has been blocked.`
- Production listing still shows the newest Ready deployment at `19h` old:
  - `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
- Production alias inspection confirms `https://pot-puce-seven.vercel.app` still points to:
  - deployment id `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`,
  - deployment URL `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`,
  - created `Fri Jun 12 2026 22:58:02 GMT+0800`,
  - status `Ready`.

## Known Risks

- `seasonPhase` currently uses observed cache history, not a configured official league start date. Full league-phase confidence still depends on longer Postgres history.
- Phase-bias weights are conservative heuristics and should be recalibrated once more historical league data is available.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Vercel production deployment may remain blocked by the connected team's fair-use state.

## Next Checkpoint

Continue Phase 4 by adding stronger volatility compression persistence metrics or by exposing season-phase filter/drilldown affordances in the quant UI.
