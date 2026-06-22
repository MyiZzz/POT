# Checkpoint: Phase 0 Backtest History Smoke Coverage

- checkpoint name: phase-0-backtest-history-smoke-coverage
- phase: Phase 0 - Repo, Git, checkpoint, and baseline verification
- created at: 2026-06-22T13:13:52+08:00
- implementation commit: same checkpoint commit
- git tag: phase-0-backtest-history-smoke-coverage

## Objective

Close a deployment verification gap by adding persisted backtest history API probes to production smoke checks.

## Completed Work

- Added production smoke probes for `/api/backtest/history` JSON, Markdown, and CSV.
- Kept the probes read-only and aligned with the existing persisted backtest history route.
- Updated smoke test fixtures and assertions to cover the new endpoint rows.
- Updated deployment documentation to list persisted backtest history as part of production smoke.

## Changed Files

- `src/lib/ingestion/productionSmoke.ts`
- `tests/unit/productionSmoke.test.ts`
- `docs/deployment.md`
- `docs/checkpoints/phase-0-backtest-history-smoke-coverage.md`

## Database Migrations

- None.
- No Postgres writes were performed.
- Docker/Compose was not started.

## Commands Run

```powershell
npm.cmd test -- --run tests/unit/productionSmoke.test.ts
npm.cmd --silent run cli -- deploy smoke --url https://pot-puce-seven.vercel.app --timeout-ms 8000 --retry-count 0 --format csv
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --include-unit-tests --format json
```

## Verification Result

- Focused production smoke tests passed: 1 file, 14 tests.
- `deploy smoke --format csv` exited 0 and emitted the new `backtest_history`, `backtest_history_markdown`, and `backtest_history_csv` endpoint rows.
- The live smoke run against `https://pot-puce-seven.vercel.app` still reported local 8-second request aborts and `production ingestion status unavailable`; this is current production reachability evidence, not a unit/build failure.
- Typecheck passed.
- Lint passed with zero warnings.
- Full unit suite passed: 33 files, 390 tests.
- Production build passed and listed `/api/backtest/history` in the Next.js route table.
- Local Phase 1 verifier exited 0 and reported `pass=25`, `warning=1`, `blocked=1`.
- The remaining verifier warning is local Docker/Compose availability.
- The remaining verifier block is local warehouse sync because `POT_LOCAL_DATABASE_URL` is not configured.

## Smoke Surface Result

Production smoke now checks:

- `/api/backtest/history`
- `/api/backtest/history?format=markdown`
- `/api/backtest/history?format=csv`

These probes prove the persisted backtest summary API is reachable and returns the expected report formats after deployment.

## Deployment Status

- Commit push should still trigger the GitHub Actions `Deploy to Vercel` workflow.
- The deployment workflow is expected to fail before deployment until repository secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` are configured.
- The live production smoke check currently cannot prove endpoint readiness from this local shell because endpoint requests abort at the configured 8-second timeout.
- Vercel project `pot` remains `live=false` until deployment credentials or local CLI connectivity are restored.

## Known Risks

- This checkpoint extends smoke coverage only; it does not configure Vercel deployment secrets or database URLs.
- Production smoke can only prove the active deployment once Vercel is live and reachable from the local shell.

## Next Checkpoint

- Restore the Vercel deployment secrets so pushed commits can produce current production deployments, or continue closing deployment and Phase 1 verification gaps that do not require secrets.
