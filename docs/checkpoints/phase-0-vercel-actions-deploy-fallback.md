# Checkpoint: Phase 0 Vercel Actions Deploy Fallback

- checkpoint name: phase-0-vercel-actions-deploy-fallback
- phase: Phase 0 - Deployment Evidence
- created at: 2026-06-22T08:26:02+08:00
- implementation commit: 772cd6b025407215e17af0720731650571200bb0
- git tag: phase-0-vercel-actions-deploy-fallback

## Objective

Add a repository-owned production deployment path for the connected Vercel project so `main` pushes can deploy through GitHub Actions when Vercel's native Git integration or a local Vercel CLI login is unavailable.

## Completed Work

- Added `.github/workflows/deploy-vercel.yml`.
- The workflow runs on pushes to `main` and manual `workflow_dispatch`.
- The workflow checks `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` before checkout, install, build, or deploy.
- Missing Vercel CI secrets cause an explicit skip message instead of a failed or misleading deploy attempt.
- When all three secrets exist, the workflow runs:
  - `npm ci`
  - `npm run typecheck`
  - `npm run lint`
  - `npm test`
  - `vercel pull --yes --environment=production`
  - `vercel build --prod`
  - `vercel deploy --prebuilt --prod`
- Updated deployment docs with the required repository secrets and the deploy fallback behavior.
- Added regression coverage that keeps deploy secrets out of `.env.example` and verifies the workflow stays guarded.

## Changed Files

- `.github/workflows/deploy-vercel.yml`
- `docs/deployment.md`
- `tests/unit/vercelConfig.test.ts`
- `docs/checkpoints/phase-0-vercel-actions-deploy-fallback.md`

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
git diff --check
git check-ignore -v .env.local
git check-ignore -v .env
git ls-files | Select-String -Pattern '(^|/)\.env($|\.|/)'
```

High-confidence tracked-file secret scan:

```powershell
AKIA[0-9A-Z]{16}|ASIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|sk-[A-Za-z0-9_-]{20,}|xox[baprs]-[A-Za-z0-9-]{20,}|gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|vercel_[A-Za-z0-9]{20,}|-----BEGIN (RSA |OPENSSH |EC |DSA )?PRIVATE KEY-----
```

## Verification Result

- Targeted Vercel config/workflow test passed: 1 file, 6 tests.
- Typecheck passed.
- Lint passed with zero warnings.
- Full unit suite passed: 33 files, 379 tests.
- Production build passed.
- Phase verifier local mode with unit evidence exited 0 and reported:
  - `pass=25`
  - `warning=1`
  - `blocked=1`
- The remaining warning is local runtime readiness because Docker/Compose is not available in this shell.
- The remaining blocked item is local sync audit because `POT_LOCAL_DATABASE_URL` is not configured.
- `.env` and `.env.local` remain ignored.
- `.env.local` was not read.
- Tracked env file output remains limited to `.env.example`.
- High-confidence secret scan found no AWS, Google, OpenAI, Slack, GitHub, Vercel token, or private-key patterns in tracked text files.

## Deployment Result

This checkpoint creates the deploy fallback path, but it did not complete a successful production deployment because the required GitHub repository secrets are not configured.

Post-push evidence:

- `main` push triggered GitHub Actions workflow `Deploy to Vercel`.
- run id: `27922491996`
- run result: `completed / success`
- run duration: `5s`
- workflow log line: `Vercel deployment skipped; missing repository secret(s): VERCEL_TOKEN VERCEL_ORG_ID VERCEL_PROJECT_ID`
- checkout/install/build/deploy steps did not run because the secret guard reported `configured=false`.
- Vercel project `pot` still reported `live: false`.
- Vercel latest deployment remained `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`.
- Vercel latest deployment commit remained `07a563becc295c98bfe24169713a226ae361996d`.
- No deployment was observed for implementation commit `772cd6b025407215e17af0720731650571200bb0` or checkpoint commit `ac872b5`.

Required repository secrets for the next deploy attempt:

- `VERCEL_TOKEN`
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`

## Known Risks

- This does not fix the existing local Vercel CLI OIDC/TLS issue.
- This does not fix the previously observed Vercel native Git integration gap.
- Production deployment is now explicitly waiting on repository-level Vercel CI secrets.
- Production Phase 1 warehouse completion still requires `DATABASE_URL` and migration/audit evidence.

## Next Checkpoint

- Add the required Vercel CI repository secrets, rerun the `Deploy to Vercel` workflow, then inspect the resulting Vercel deployment id, URL, commit SHA, and smoke output.
