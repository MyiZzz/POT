# Checkpoint: phase-4-quant-backtest-family-label-drilldowns

## Phase

Phase 4: Long-term quant signal engine.

## Objective

Expose quant backtest performance by combined signal family and label so replay analysis can inspect bucket behavior beyond separate family-only and label-only tables.

## Completed Work

- Added `quantBacktestFamilyLabelDrilldowns` in `src/lib/quant/view.ts`.
- Added family-and-label replay rows with:
  - signal family,
  - research label,
  - sample count,
  - win rate,
  - average return,
  - median return,
  - false-positive proxy,
  - liquidity impact proxy.
- Added a combined replay bucket table to `/backtest`.
- Added filter links for each family-and-label bucket.
- Kept the existing family, label, category, and recent trade tables intact.
- Added a regression test that validates the drilldown rows against actual backtest trades.

## Changed Files

- `docs/checkpoints/phase-4-quant-backtest-family-label-drilldowns.md`
- `src/app/backtest/page.tsx`
- `src/lib/quant/view.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

None.

This is a read-only UI and view-helper improvement. It does not write Postgres rows or alter schemas.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/quantSignals.test.ts
npm.cmd run typecheck
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- deploy smoke --url http://127.0.0.1:49196 --concurrency 1 --retry-count 1 --retry-delay-ms 250
```

## Verification Result

- Focused quant signal tests passed: 1 file, 28 tests.
- Typecheck passed.
- Full unit suite passed: 29 files, 261 tests.
- Lint passed with zero warnings.
- Production build passed.
- `phase verify --include-unit-tests` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials.
  - passed checks: `15`.
  - warnings: `0`.
  - blocked checks: `3`.
  - dry-run evidence included `1134` assets, `1134` market snapshots, `3316` exchange pairs, and `29` raw samples.
  - market-scope evidence still included `3320` exchange pairs.
  - bounded Phase 1 unit suite passed: 11 files, 168 tests.
- Local cache freshness passed:
  - cache status: `fresh`.
  - cache age: `14` minutes during phase verification.

## UI / Browser Verification

- Local production server was started on port `49196` with temporary local refresh secrets.
- Readiness polling used `/api/sources`.
- Local production `deploy smoke` returned:
  - smoke ok: `yes`.
  - phase 1 ready: `no`.
  - cache status: `fresh`.
  - cache age: `15` minutes.
  - market snapshots: `1134`.
  - exchange pairs: `3320`.
  - raw samples: `29`.
  - latest strategies: `5`.
  - backtest available: `yes`.
  - cron protected: `yes`.
  - database configured: `no`.
  - database connected: `no`.
  - remote sync status: `not_configured`.
  - local sync status: `not_configured`.
- Smoke endpoint coverage included:
  - app pages `/`, `/dashboard`, `/scanner`, `/market`, `/quant`, `/backtest`, `/sources`,
  - source, ingestion, market, strategy, quant, backtest, and benchmark APIs,
  - markdown and CSV export variants,
  - dynamic market asset page and APIs,
  - dynamic strategy detail page and markdown export,
  - refresh and cron 401 protection checks.
- Additional `/backtest` HTML content check passed for:
  - `Family / label drilldown`,
  - `Combined replay buckets`.
- The temporary local production server was stopped after verification.

## Data Verification

- No live Postgres rows were written.
- Phase verification and deploy smoke were read-only.
- Tracked changes remained limited to the backtest page, quant view helper, focused test, and this checkpoint.

## Strategy Test Result

- No short-term strategy generation, route math, ROI formula, playbook logic, scanner ranking, or trade simulation formula changed.
- Quant backtest calculation behavior remains unchanged; this checkpoint only adds a combined family-and-label view over existing trades.

## Production Deployment Verification

- Implementation commit `5f6d56d2b184e386222fc3fdd316d632d0a5dbf4` was pushed to `origin/main`.
- Git tag `phase-4-quant-backtest-family-label-drilldowns-prod` was pushed.
- The combined `git tag`, `git push origin main`, and tag push command timed out after local tag creation.
- Follow-up inspection confirmed `origin/main` already pointed at `5f6d56d2b184e386222fc3fdd316d632d0a5dbf4`.
- The first tag-only push hit a transient GitHub connection reset.
- The second tag-only push succeeded:
  - `phase-4-quant-backtest-family-label-drilldowns-prod -> phase-4-quant-backtest-family-label-drilldowns-prod`.
- Manual production deploy was attempted with:
  - `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
- Vercel rejected the deploy before creating a new production deployment:
  - `Error: Your Team exceeded our fair use limits and has been blocked.`
- Production listing still shows the newest Ready deployment at `21h` old:
  - `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
- Production alias inspection confirms `https://pot-puce-seven.vercel.app` still points to:
  - deployment id `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`,
  - deployment URL `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`,
  - created `Fri Jun 12 2026 22:58:02 GMT+0800`,
  - status `Ready`.

## Known Risks

- The combined rows summarize only evaluated replay trades in the selected replay window; sparse family-label buckets can still be noisy.
- Filter links intentionally target family and label only; category remains a separate drilldown dimension.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Vercel production deployment may remain blocked by the connected team's fair-use state.

## Next Checkpoint

Continue Phase 4 by adding filter presets for persistence-oriented signal families, or add category-aware family-label replay slices once more history is available.
