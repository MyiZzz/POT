# Checkpoint: phase-1-cron-plan-guardrail

## Phase

Phase 1: production scheduler readiness and deployment guardrails.

## Objective

Keep the production refresh scheduler aligned with the near-hourly ingestion goal without reintroducing a Vercel Cron expression that fails on Hobby-plan deployments.

## Completed Work

- Clarified `docs/deployment.md` so the daily Vercel Cron registration is explicitly tied to Vercel Hobby cron frequency limits.
- Documented GitHub Actions as the hourly scheduler fallback for near-hourly cache refresh, scheduler evidence, manual recovery, and cache continuity.
- Documented that Vercel Cron can be moved to the hourly target only after the project plan supports sub-daily cron intervals and deployment succeeds.
- Added unit coverage that locks the deployment doc to the daily Vercel cron schedule, the hourly GitHub Actions fallback, and the Vercel Cron usage/pricing reference.

## Changed Files

- `docs/checkpoints/phase-1-cron-plan-guardrail.md`
- `docs/deployment.md`
- `tests/unit/vercelConfig.test.ts`

## Database Migrations

None.

This checkpoint only changes deployment documentation and guardrail tests.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/vercelConfig.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes
npm.cmd exec --package vercel@54.9.1 -- vercel inspect https://pot-puce-seven.vercel.app
```

## Verification Result

- Vercel config tests passed: 1 file, 4 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 22 files, 217 tests.
- Production build passed and generated the expected app/API route graph.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing environment configuration.
  - bounded Phase 1 unit suite passed: 11 files, 151 tests.
  - cron readiness evidence preserves deployable Vercel daily cron plus the hourly GitHub Actions fallback.

## Data Verification

- No cache files or Postgres rows were written.
- The project still reports missing `CRON_SECRET or POE2ARB_REFRESH_SECRET`, `DATABASE_URL`, and `POT_LOCAL_DATABASE_URL` where relevant.

## Strategy Test Result

The full unit suite still includes strategy verification. No strategy generation, ranking, or execution-playbook logic changed in this checkpoint.

## UI / Browser Verification

No browser UI changed. Production build verification passed.

## Production Deployment Verification

- Pushed `main` to GitHub with implementation commit `c45d045`.
- Pushed tag `phase-1-cron-plan-guardrail-prod`.
- Manual Vercel production deployment for `c45d045` did not start:
  - command: `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
  - result: `Your Team exceeded our fair use limits and has been blocked.`
  - Vercel help URL: `http://vercel.link/fair-use`
- Production alias inspection still points to the older deployment:
  - alias: `https://pot-puce-seven.vercel.app`
  - deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - deployment URL: `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
  - created: `Fri Jun 12 2026 22:58:02 GMT+0800`
- The connected Vercel production deployment has not been updated to `c45d045` because of the account/team fair-use block.

## Known Risks

- Production Vercel deployment is still expected to remain externally blocked until the current team/account fair-use issue is resolved.
- If the Vercel project plan changes, the cron schedule can be revisited, but it must be verified by deployment before replacing the GitHub Actions hourly fallback.

## Next Checkpoint

Continue Phase 1 readiness work by resolving environment blockers or improving deploy/scheduler evidence around the existing fallback path.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-cron-plan-guardrail-prod`
