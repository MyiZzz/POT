# Checkpoint: phase-1-vercel-disabled-blocker

## Phase

Phase 1: production deployment verification and warehouse readiness.

## Objective

Make production verification surface Vercel `DEPLOYMENT_DISABLED` as a first-class blocker instead of a generic endpoint or ingestion failure.

## Completed Work

- Added shared Vercel deployment-disabled detection for production HTTP checks.
- Updated `deploy smoke` to report `Vercel deployment disabled` as the primary Phase 1 blocker when production endpoints return 402 `DEPLOYMENT_DISABLED`.
- Updated `deploy env` to preserve the 402 body evidence, report the same blocker, and add the Vercel live-state recovery action item.
- Updated deployment documentation with the recovery order for Vercel live-state failures.
- Added unit coverage for production smoke and deployment environment audit.

## Changed Files

- `docs/checkpoints/phase-1-vercel-disabled-blocker.md`
- `docs/deployment.md`
- `src/lib/ingestion/deploymentEnvAudit.ts`
- `src/lib/ingestion/deploymentHttpStatus.ts`
- `src/lib/ingestion/productionSmoke.ts`
- `tests/unit/deploymentEnvAudit.test.ts`
- `tests/unit/productionSmoke.test.ts`

## Database Migrations

None.

This checkpoint only changes read-only deployment verification reporting.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/productionSmoke.test.ts tests/unit/deploymentEnvAudit.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- deploy smoke --url https://pot-puce-seven.vercel.app --proxy http://127.0.0.1:7890 --concurrency 1 --retry-count 0 --retry-delay-ms 1000 --format json
npm.cmd --silent run cli -- deploy env --url https://pot-puce-seven.vercel.app --repo MyiZzz/POT --proxy http://127.0.0.1:7890 --retry-count 0 --retry-delay-ms 1000 --format json
npm.cmd --silent run cli -- phase verify --include-scheduler --include-env --production-url https://pot-puce-seven.vercel.app --repo MyiZzz/POT --proxy http://127.0.0.1:7890 --concurrency 1 --retry-count 0 --retry-delay-ms 1000 --format markdown
npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes
```

## Verification Result

- Targeted production smoke and deployment env audit tests passed: 2 files, 15 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 21 files, 213 tests.
- Production build passed and generated the expected app/API route graph.
- Live `deploy smoke` against `https://pot-puce-seven.vercel.app` reported `Vercel deployment disabled` with 28 failed endpoints returning 402 `DEPLOYMENT_DISABLED`.
- Live `deploy env` against `https://pot-puce-seven.vercel.app` reported `Vercel deployment disabled`, preserved the production 402 evidence, and confirmed GitHub required secrets `CRON_SECRET` and `REFRESH_URL` are present by name.
- Live `phase verify --include-env --include-scheduler` reported `Vercel deployment disabled` in both the production smoke and deployment environment audit sections.
- GitHub push succeeded for implementation commit `3628873`.
- Manual Vercel production deploy failed because the team is blocked by Vercel fair-use limits.

## Data Verification

- Production smoke should classify 402 `DEPLOYMENT_DISABLED` as `Vercel deployment disabled`.
- Deployment env audit should preserve `DEPLOYMENT_DISABLED` evidence without exposing secret values.
- Reports should recommend restoring the Vercel project or account live state before rerunning production checks.

## Strategy Test Result

Not a strategy-ranking change. Existing strategy tests must pass as part of the full suite.

## UI / Browser Verification

No browser UI changed. Build verification is still required before deployment.

## Production Deployment Verification

- Pushed `main` to GitHub with implementation commit `3628873`.
- Pushed tag `phase-1-vercel-disabled-blocker-prod`.
- Manual Vercel production deployment for `3628873` did not start:
  - command: `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
  - result: `Your Team exceeded our fair use limits and has been blocked.`
  - Vercel help URL: `http://vercel.link/fair-use`
- Vercel project metadata still reports:
  - project id: `prj_HxYDmM5WcjD71LGHYyh0EPhXuEzs`
  - live: `false`
  - latest deployment: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - latest deployment state: `READY`
- The connected Vercel production deployment has not been updated to `3628873` because of the account/team fair-use block.

## Known Risks

- This change does not restore Vercel project live state; it only makes the blocker explicit.
- Vercel deployment is blocked at the team/account level by fair-use limits.
- Phase 1 still requires production `DATABASE_URL`, migrations, remote sync, and local sync after Vercel availability is restored.

## Next Checkpoint

Resolve the Vercel fair-use block and restore project live state, then deploy `main`, configure production `DATABASE_URL`, run migrations, and rerun `phase verify --include-env --include-scheduler`.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-vercel-disabled-blocker-prod`
