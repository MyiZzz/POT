# Checkpoint: phase-1-env-audit-control-plane

## Phase

Phase 1: Postgres data foundation and full market ingestion verification.

## Objective

Let `phase verify --include-env` record Vercel/GitHub deployment environment evidence even when no production URL is configured. This makes the Phase 1 report able to surface the connected Vercel project `live:false` blocker from control-plane evidence instead of silently skipping the deployment environment audit.

## Completed Work

- Updated `phase verify --include-env` so it always builds a deployment environment audit outside `--local-only`.
- Preserved the existing production runtime path when `--production-url`, `POT_PRODUCTION_URL`, or `REFRESH_URL` is available.
- Added an offline deployment audit path when no production URL is available.
- The offline path reads:
  - local `.vercel/project.json`,
  - local `vercel.json`,
  - GitHub secret and variable names,
  - optional `--vercel-evidence-json`.
- Moved Phase verifier `generatedAt` before audit construction so the offline audit and Phase report use the same timestamp.
- Updated Phase verifier guidance to distinguish Vercel/GitHub configuration evidence from production runtime evidence.
- Added a regression test proving `Vercel project live state` remains visible when the production URL is not configured.

## Changed Files

- `docs/checkpoints/phase-1-env-audit-control-plane.md`
- `src/cli/index.ts`
- `src/lib/ingestion/phase1Verification.ts`
- `tests/unit/deploymentEnvAudit.test.ts`
- `tests/unit/phaseVerification.test.ts`

## Database Migrations

None.

This checkpoint only changes read-only verification behavior and tests. It does not write Postgres rows, alter schemas, or apply migrations.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/deploymentEnvAudit.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent run cli -- phase verify --include-env --vercel-evidence-json %TEMP%/pot-vercel-evidence-disabled-ascii.json --format markdown --retry-count 0 --concurrency 2 --timeout-ms 10000
npm.cmd --silent test -- tests/unit/phaseVerification.test.ts tests/unit/deploymentEnvAudit.test.ts
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown --retry-count 0 --concurrency 2 --timeout-ms 10000
git diff --check
changed-content secret pattern scan
```

## Verification Result

- Focused deployment environment audit tests passed: 1 file, 13 tests.
- Focused Phase verifier and deployment environment tests passed: 2 files, 43 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 32 files, 360 tests.
- Production build passed.
- Phase 1 verifier with bounded unit evidence completed: 25 passed, 1 warning, 3 blocked.
- Bounded Phase 1 unit evidence passed: 12 files, 240 tests.
- Real read-only CLI path with `--include-env --vercel-evidence-json` and no production URL reported:
  - `Deployment environment evidence was read from not configured and GitHub repository MyiZzz/POT`.
  - `vercel project live: no`.
  - blocker: `Vercel project live state`.
  - latest deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`.
- `git diff --check` passed.
- Secret hygiene scan found no secret values; only public env/secret names appeared in code and tests.

## Remaining Blockers

- Remote sync audit is blocked because `DATABASE_URL` is not configured in this environment.
- Local sync audit is blocked because `POT_LOCAL_DATABASE_URL` is not configured in this environment.
- Protected hourly cron readiness is blocked by missing `CRON_SECRET` or `POE2ARB_REFRESH_SECRET`, and missing `DATABASE_URL`.
- Local runtime readiness is warning because Docker CLI/Compose is not available on PATH.
- Vercel project `pot` remains externally blocked with `live:false`.

## Operational Boundaries

- Did not read or print `.env.local`.
- Did not start Docker or Docker Compose.
- Did not write Postgres rows.
- Did not apply database migrations.
- Did not trigger direct `vercel --prod`.
- Did not send refresh secrets or call protected refresh endpoints.

## Strategy Test Result

No strategy generation, route math, playbook logic, scanner ranking, or backtest simulation changed.

## UI / Browser Verification

`npm.cmd --silent run build` passed for the Next.js app and generated all app routes. No UI layout or browser interaction changed.

## Production Deployment Verification

After pushing this checkpoint, Vercel control-plane checks still showed:

- project id: `prj_HxYDmM5WcjD71LGHYyh0EPhXuEzs`
- project name: `pot`
- project live: `false`
- latest deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
- latest deployment state: `READY`
- latest deployment target: `production`
- deployments after `1781276282318`: `0`

Public runtime check still returned `402 DEPLOYMENT_DISABLED` for `https://pot-puce-seven.vercel.app/api/ingestion`.

## Known Risks

- This checkpoint makes the blocker visible in local reports, but it does not restore the Vercel project/account live state.
- Runtime `/api/ingestion` freshness still cannot be proven until the Vercel project is live and production env vars are configured.
- GitHub secret and variable listing depends on local `gh` availability and permissions; unreadable names are reported as audit evidence errors.

## Next Checkpoint

Keep improving local Phase 1 verification and checkpoint quality while treating Vercel `live:false` as an external project/account state blocker.

## Commit Hash

Implementation commit: `fcc26815cb079623d303c31a1512d079447a77b3`

## Git Tag

`phase-1-env-audit-control-plane`
