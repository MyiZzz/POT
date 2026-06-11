# Checkpoint: phase-1-production-smoke-ingestion-report

## Phase

Phase 1: Postgres data foundation and full market ingestion.

## Objective

Strengthen production smoke verification so deployments prove both the JSON ingestion status endpoint and the Markdown ops report remain available after each Vercel release.

## Completed Work

- Added `/api/ingestion?format=markdown` to the production smoke endpoint set.
- Added endpoint-level content-type and body-marker validation for smoke probes.
- Required the ingestion Markdown endpoint to return `text/markdown` and include `# Ingestion Status`.
- Included endpoint content type in the production smoke Markdown table.
- Added regression coverage for successful Markdown smoke validation and malformed Markdown report failures.
- Kept the smoke check read-only and credential-free.
- Documented the expanded smoke behavior in `docs/deployment.md`.
- Stabilized quant API route tests by mocking fixture storage instead of relying on runtime storage environment variables.

## Changed Files

- `docs/checkpoints/phase-1-production-smoke-ingestion-report.md`
- `docs/deployment.md`
- `src/lib/ingestion/productionSmoke.ts`
- `tests/unit/productionSmoke.test.ts`
- `tests/unit/quantSignals.test.ts`

## Runtime Data Updated

No runtime market data was intentionally changed by this checkpoint.

## Database Migrations

None.

This checkpoint improves release verification only. It does not alter warehouse schema or persistence behavior.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/productionSmoke.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test -- tests/unit/quantSignals.test.ts
npm.cmd --silent test
npm.cmd --silent run build
git diff --check
npm.cmd --silent run cli -- deploy smoke --url https://pot-puce-seven.vercel.app --proxy http://127.0.0.1:7890 --format json
```

## Verification Result

- Targeted production smoke tests passed: 1 file, 4 tests.
- Quant signal tests passed with fixture storage mock: 1 file, 21 tests.
- Full unit suite passed: 17 files, 172 tests.
- Typecheck passed.
- Lint passed.
- Production build passed.
- `git diff --check` passed.
- Local deploy smoke against the production alias returned `ok: true`, `endpointOk: true`, and `ingestion_markdown: true` with `text/markdown; charset=utf-8`.

## Strategy Test Result

Existing strategy, benchmark, backtest, dashboard, database, refresh, source, and quant tests passed as part of the full suite. This checkpoint does not change strategy ranking or route math.

## UI / Browser Verification

No browser UI changed. Production verification is via the CLI deploy smoke command and the Vercel deployment smoke in Phase 1 verification.

## Known Risks

- Phase 1 readiness remains blocked by external production requirements: `DATABASE_URL`, remote/local sync configuration, production cache freshness, and hourly scheduler plan support.
- The smoke check validates the report route shape and marker, not the correctness of every Markdown line.
- Markdown smoke validation depends on the public ingestion status report staying intentionally unauthenticated.

## Next Checkpoint

Continue Phase 1 by reducing production cache freshness risk or wiring database-backed ingestion once `DATABASE_URL` is available.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-production-smoke-ingestion-report-prod`
