# Checkpoint: phase-1-production-smoke-cli

## Phase

Phase 1: Postgres Data Foundation

## Objective

Add a repeatable production deployment smoke check so each connected Vercel deployment can be verified with the same CLI evidence instead of ad hoc PowerShell requests.

## Completed Work

- Added `deploy smoke` to the CLI.
- Added `src/lib/ingestion/productionSmoke.ts` to probe the production app without refresh credentials.
- Verified `/`, `/api/sources`, and `/api/ingestion` return 200.
- Verified unauthenticated `/api/refresh` and `/api/cron/refresh` return 401.
- Extracted production `/api/ingestion` evidence for cache freshness, row counts, strategy count, database state, cron protection, and sync blockers.
- Added `--proxy` support for local Windows environments where Node.js cannot reach Vercel directly but the system browser or PowerShell can.
- Added `undici` as an explicit dependency for proxy-agent support.
- Added `POT_PRODUCTION_URL` to `.env.example` as a non-secret local CLI convenience.
- Documented post-deployment smoke usage in `docs/deployment.md`.
- Added unit tests for successful smoke evidence and accidental public refresh endpoints.

## Changed Files

- `.env.example`
- `docs/deployment.md`
- `docs/checkpoints/phase-1-production-smoke-cli.md`
- `package.json`
- `package-lock.json`
- `src/cli/index.ts`
- `src/lib/ingestion/productionSmoke.ts`
- `tests/unit/productionSmoke.test.ts`
- `tests/unit/vercelConfig.test.ts`

## Runtime Data Updated

None by this checkpoint. The new production smoke command is read-only and does not send refresh credentials.

## Database Migrations

None.

## Commands Run

```bash
npm.cmd install undici@6.26.0
npm.cmd --silent test -- tests/unit/productionSmoke.test.ts tests/unit/vercelConfig.test.ts tests/unit/cli.test.ts tests/unit/phaseVerification.test.ts tests/unit/ingestionStatus.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test -- tests/unit/productionSmoke.test.ts tests/unit/vercelConfig.test.ts
npm.cmd --silent test -- tests/unit/cli.test.ts tests/unit/productionSmoke.test.ts
npm.cmd --silent run cli -- deploy smoke --url https://pot-puce-seven.vercel.app --proxy http://127.0.0.1:7890 --format json
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format json
npm.cmd --silent test
```

## Verification Result

- Targeted production smoke and deployment docs tests passed.
- Typecheck passed.
- Lint passed.
- Production build passed.
- Full unit suite passed when run alone: 14 files, 135 tests.
- One parallel verification run timed out inside `tests/unit/quantSignals.test.ts` while build and Phase verifier were running at the same time; rerunning the full unit suite alone passed.
- Final Phase verifier result: 12 pass, 0 warning, 3 blocked.
- Remaining Phase verifier blockers: `remote_sync_audit`, `local_sync_audit`, and `cron_readiness`.

## Data Verification

- Final Phase verifier generated at: `2026-06-11T07:26:19.262Z`.
- Dry-run ingestion evidence: 1116 assets, 1116 market snapshots, 3002 exchange pairs, 29 raw samples.
- Dry-run latest snapshot hour: `2026-06-11T07:00:00.000Z`.
- Dry-run latest snapshot hash: `7a49d8372f0af78cc49707f328dc24de04558c21ecb2587af29fb70aecf9441c`.
- Local saved cache freshness: `fresh`, age 25 minutes, target 60 minutes.
- Production smoke cache freshness: `fresh`, age 23 minutes.
- Production smoke cache audit: 1129 market snapshots, 3016 exchange pairs, 29 raw samples.
- Production smoke source health: `poe2scout:degraded`, `poe_ninja:ok`, `poe2db:ok`.

## Strategy Test Result

- The checkpoint did not regenerate strategies.
- Production smoke verified the deployed latest strategy cache reports 20 strategies.

## UI / Browser Verification

No UI code changed.

Production deployment smoke against `https://pot-puce-seven.vercel.app` returned:

- `GET /`: 200
- `GET /api/sources`: 200
- `GET /api/ingestion`: 200
- `POST /api/refresh` without credentials: 401
- `GET /api/cron/refresh` without credentials: 401

## Production Deployment Verification

The new CLI smoke command was verified against the currently connected Vercel production alias before this checkpoint was committed:

```bash
npm.cmd --silent run cli -- deploy smoke --url https://pot-puce-seven.vercel.app --proxy http://127.0.0.1:7890 --format json
```

The report returned `ok: true`, `endpointOk: true`, and `phase1Ready: false`.

## Known Risks

- Cloud Postgres remains unavailable until `DATABASE_URL` is configured.
- Local Postgres sync remains unavailable until `POT_LOCAL_DATABASE_URL` is configured.
- Vercel hourly cron remains plan-limited unless the project is upgraded or the GitHub Actions fallback remains configured.
- In the current Windows environment, Node.js direct access to `vercel.app` resolves to an unreachable path; use `--proxy` or `HTTPS_PROXY` for local smoke checks when needed.

## Next Checkpoint

Continue Phase 1 by configuring or validating the production Postgres path, then rerun `db migrate`, persisted refresh, remote sync audit, and `deploy smoke --require-phase-ready`.

## Commit Hash

Recorded by the git commit and production tag for this checkpoint.

## Git Tag

`phase-1-production-smoke-cli-prod`
