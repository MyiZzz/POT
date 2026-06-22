# Checkpoint: Phase 0 Vercel Deploy Preflight Failfast

- checkpoint name: phase-0-vercel-deploy-preflight-failfast
- phase: Phase 0 - Repo, Git, checkpoint, and baseline verification
- created at: 2026-06-22T11:02:22+08:00
- implementation commit: same checkpoint commit
- git tag: phase-0-vercel-deploy-preflight-failfast

## Objective

Make the production deploy workflow fail loudly when Vercel deployment secrets are missing, instead of returning a green GitHub Actions run that did not deploy.

## Completed Work

- Changed `.github/workflows/deploy-vercel.yml` so missing `VERCEL_TOKEN`, `VERCEL_ORG_ID`, or `VERCEL_PROJECT_ID` exits with code 1.
- Added a GitHub step summary explaining that the Vercel deployment did not start and naming the missing repository secrets.
- Kept all build/deploy steps guarded behind the existing `configured == 'true'` preflight output.
- Updated deployment docs to describe failed preflight runs as repository/account configuration tasks.
- Updated workflow configuration tests so silent deployment skips cannot return.

## Changed Files

- `.github/workflows/deploy-vercel.yml`
- `docs/deployment.md`
- `tests/unit/vercelConfig.test.ts`
- `docs/checkpoints/phase-0-vercel-deploy-preflight-failfast.md`

## Database Migrations

- None.
- No Postgres writes were performed.
- Docker/Compose was not started.

## Commands Run

```powershell
npm.cmd test -- --run tests/unit/vercelConfig.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --include-unit-tests --format json
```

## Verification Result

- Focused workflow configuration test passed: 1 file, 6 tests.
- Typecheck passed.
- Lint passed with zero warnings.
- Full unit suite passed: 33 files, 386 tests.
- Production build passed.
- Phase verifier local mode with unit evidence exited 0 and reported `pass=25`, `warning=1`, `blocked=1`.
- The remaining verifier warning is local Docker/Compose availability.
- The remaining verifier block is local warehouse sync because `POT_LOCAL_DATABASE_URL` is not configured.

## Deployment Behavior

After this checkpoint, the deployment workflow behavior is:

- Missing Vercel deployment secrets: fail the workflow before checkout/install/build/deploy.
- Present Vercel deployment secrets: run `npm ci`, typecheck, lint, tests, `vercel pull`, `vercel build --prod`, and `vercel deploy --prebuilt --prod`.

This is intentionally stricter than the previous skipped-success behavior because a green deploy workflow should mean the deploy path actually ran.

## Known Risks

- Until `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` are configured in GitHub repository secrets, pushes to `main` will show a failed `Deploy to Vercel` workflow.
- This checkpoint does not create or repair those secrets.
- Vercel project `pot` was still observed as `live=false` before this checkpoint.

## Next Checkpoint

- Configure the missing Vercel deployment secrets and rerun the deploy workflow, or continue local Phase 1 improvements while deployment remains externally blocked.
