# Checkpoint: phase-4-backtest-cli-detail

## Phase

Phase 4: Long-term quant signal engine.

## Objective

Expose persisted backtest run detail artifacts through the CLI so local research workflows can request JSON or Markdown run evidence without using Vercel or requiring warehouse credentials.

## Completed Work

- Extended `report backtests` / `report backtest-runs` CLI output.
- Preserved default history behavior for:
  - `npm run cli -- report backtests --format markdown`
  - `npm run cli -- report backtests --format json`
- Added detail mode through:
  - `--run-id id`,
  - `--include-trades` or `--detail`,
  - `--trade-limit n`.
- Detail mode reuses `buildBacktestRunDetailReport`.
- Markdown detail mode reuses `backtestRunDetailMarkdown`.
- JSON detail mode emits the structured detail report.
- Updated CLI usage text to document the new flags.
- Added regression tests for:
  - CLI usage text,
  - skipped JSON detail output with no `DATABASE_URL`,
  - skipped Markdown detail output with no `POT_LOCAL_DATABASE_URL`.

## Changed Files

- `docs/checkpoints/phase-4-backtest-cli-detail.md`
- `src/cli/index.ts`
- `tests/unit/cli.test.ts`

## Database Migrations

None.

This checkpoint only reads persisted backtest run evidence when a warehouse is configured. In the local no-credential path it returns skipped reports and does not connect to Postgres.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd --silent test
npm.cmd run lint
npm.cmd run build
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- data refresh --format markdown
npm.cmd run cli -- phase verify --include-unit-tests
npm.cmd run cli -- deploy smoke --url http://127.0.0.1:49278 --concurrency 1 --retry-count 1 --retry-delay-ms 250
npm.cmd --silent run cli -- report backtests --run-id backtest:abc123 --include-trades --trade-limit 4 --format json
npm.cmd --silent run cli -- report backtests --run-id quant-backtest:xyz789 --detail --trade-limit 3 --local --format markdown
```

## Verification Result

- Focused CLI test passed: 1 file, 16 tests.
- Typecheck passed.
- Full unit suite passed: 29 files, 271 tests.
- Lint passed with zero warnings.
- Production build passed.
- First `phase verify --include-unit-tests` completed with:
  - passed checks: `14`,
  - warnings: `1`,
  - blocked checks: `3`.
  - The warning was local cache freshness: cache age `66` minutes against a `60` minute target.
- Ran local `data refresh --format markdown` to refresh ignored local cache files:
  - poe2scout degraded with validation warnings,
  - poe_ninja ok,
  - poe2db ok,
  - saved `1134` market snapshots, `3616` exchange edges, and `29` raw samples.
- Second `phase verify --include-unit-tests` completed with:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing credentials.
  - passed checks: `15`.
  - warnings: `0`.
  - blocked checks: `3`.
  - dry-run evidence included `1134` assets, `1134` market snapshots, `3616` exchange pairs, and `29` raw samples.
  - local cache freshness passed with cache age `1` minute.
  - bounded Phase 1 unit suite passed: 11 files, 172 tests.

## UI / Browser Verification

- Local production server was started on port `49278` with temporary local refresh secrets.
- Local production `deploy smoke` returned:
  - smoke ok: `yes`.
  - phase 1 ready: `no`.
  - cache status: `fresh`.
  - cache age: `2` minutes.
  - market snapshots: `1134`.
  - exchange pairs: `3616`.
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
- Additional CLI assertions passed:
  - detail JSON includes `runId: backtest:abc123`,
  - detail JSON includes `tradeLimit: 4`,
  - detail JSON reports skipped without credentials,
  - detail Markdown includes `# Backtest Run Detail`,
  - detail Markdown includes `- target: local`,
  - detail Markdown includes `- run id: quant-backtest:xyz789`,
  - detail Markdown includes `- trade limit: 3`,
  - neither output leaks `postgres://` or `password`.
- The temporary local production server was stopped after verification. A follow-up port check confirmed no listener remained on `49278`.

## Data Verification

- No live Postgres rows were written.
- The local `data refresh` updated ignored cache artifacts under `data/`; no tracked data files exist under `data/`.
- Phase verification and deploy smoke were read-only after the local cache refresh.
- CLI detail reports remain safe without credentials.

## Strategy Test Result

- No short-term strategy generation, route math, ROI formula, playbook logic, scanner ranking, or trade simulation formula changed.
- Quant backtest formula behavior remains unchanged; this checkpoint only exposes existing persisted run detail reports through the CLI.

## Production Deployment Verification

- Production deployment was intentionally skipped for this local-first checkpoint per the active user instruction: do not work on Vercel now; continue locally and update Vercel integration later.

## Known Risks

- Real non-empty CLI detail artifacts require a configured `DATABASE_URL` or `POT_LOCAL_DATABASE_URL`.
- Detail artifacts remain bounded by `--trade-limit`.
- `phase verify` still cannot pass fully without `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, and production refresh secret configuration.
- Production remains behind local work until Vercel is resumed.

## Next Checkpoint

Continue local Phase 4 by adding persisted run detail presentation on `/backtest` once a warehouse is available, or by expanding CLI/report coverage for quant backtest persistence while staying safe without credentials. Resume Vercel deployment only after the user asks to reconnect production.

## Commit Hash

`12ffa56f4bc002389c8dc01783589e3e076ac8db`

## Git Tag

`phase-4-backtest-cli-detail-local`
