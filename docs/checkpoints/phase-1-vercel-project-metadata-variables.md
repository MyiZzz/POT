# Checkpoint: phase-1-vercel-project-metadata-variables

## Phase

Phase 1: Production Readiness

## Objective

Reduce the Vercel deployment blocker surface by treating linked Vercel project metadata as non-token GitHub repository variables while keeping `VERCEL_TOKEN` as a required secret.

## Completed Work

- Updated the Deploy to Vercel workflow to read `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` from GitHub repository variables, with legacy secret fallback.
- Kept `VERCEL_TOKEN` as the only required Vercel deploy token secret.
- Changed the workflow preflight failure message from missing secrets to missing deployment configuration.
- Extended deployment environment audit output with required and missing GitHub deployment variables.
- Preserved legacy failed-run diagnosis for old workflow logs while suppressing stale legacy action items once the required project metadata variables are present.
- Added phase verification evidence for required, present, and missing GitHub variables.
- Updated deployment documentation and regression coverage.
- Set GitHub repository variables for the linked Vercel project metadata:
  - `VERCEL_ORG_ID=team_5aWFAdUVfBO7QK0QBzdN4Bmm`
  - `VERCEL_PROJECT_ID=prj_HxYDmM5WcjD71LGHYyh0EPhXuEzs`

## Changed Files

- `.github/workflows/deploy-vercel.yml`
- `docs/deployment.md`
- `src/lib/ingestion/deploymentEnvAudit.ts`
- `src/lib/ingestion/phase1Verification.ts`
- `tests/unit/deploymentEnvAudit.test.ts`
- `tests/unit/phaseVerification.test.ts`
- `tests/unit/vercelConfig.test.ts`
- `docs/checkpoints/phase-1-vercel-project-metadata-variables.md`

## Database Migrations

None.

## Commands Run

```bash
gh variable set VERCEL_ORG_ID -R MyiZzz/POT --body "team_5aWFAdUVfBO7QK0QBzdN4Bmm"
gh variable set VERCEL_PROJECT_ID -R MyiZzz/POT --body "prj_HxYDmM5WcjD71LGHYyh0EPhXuEzs"
gh variable list -R MyiZzz/POT --json name,value,updatedAt
npm.cmd test -- tests/unit/deploymentEnvAudit.test.ts tests/unit/vercelConfig.test.ts tests/unit/phaseVerification.test.ts
npm.cmd run typecheck
npm.cmd --silent run cli -- deploy env --repo MyiZzz/POT --include-failure-log --format json
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- . ':!docs/checkpoints' | Select-String -Pattern 'postgres://[^\s<]|postgresql://[^\s<]|VERCEL_TOKEN=[A-Za-z0-9]|DATABASE_URL=[A-Za-z0-9]|CRON_SECRET=[A-Za-z0-9]|BLOB_READ_WRITE_TOKEN=[A-Za-z0-9]|sk-[A-Za-z0-9_-]{20,}|gho_[A-Za-z0-9_]{20,}|BEGIN (RSA|OPENSSH|EC|DSA) PRIVATE KEY' -CaseSensitive:$false
git ls-files .env.local .env .vercel node_modules .next
```

## Verification Result

- GitHub variables were set for `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`.
- Focused deployment environment tests passed: 3 files, 58 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Deployment environment audit now reports:
  - `missingRequiredSecrets: VERCEL_TOKEN`
  - `missingRequiredVariables: none`
  - `variables: VERCEL_ORG_ID, VERCEL_PROJECT_ID`
- Lint passed with `eslint . --max-warnings=0`.
- Full test suite passed: 33 files, 401 tests.
- Production build passed and generated all current app and API routes.
- `git diff --check` passed.
- Secret pattern scan over the code diff returned no matches.
- `.env.local`, `.env`, `.vercel`, `node_modules`, and `.next` are not tracked by git.

## Known Risks

- Production Vercel deployment is still blocked until a real `VERCEL_TOKEN` GitHub repository secret is configured.
- The latest Deploy to Vercel run before this checkpoint was still the old failure on commit `9f6175e3eb19464dabff1e73aa904418ad5191ee`; a new push is required to verify the updated workflow failure surface.
- Production runtime ingestion is still unavailable locally until `POT_PRODUCTION_URL` or `REFRESH_URL` points to a working production origin with the required Vercel runtime environment.
- `REQUIRE_POSTGRES_REFRESH` remains recommended only after `DATABASE_URL` is configured and migrations are applied.

## Next Checkpoint

Configure `VERCEL_TOKEN` as a GitHub repository secret, push the checkpoint, and verify that the Deploy to Vercel workflow starts deployment instead of failing during preflight configuration.

## Commit Hash

Code checkpoint commit: `b0e2a4bab295f7945fcdf164118755ee52ecf3c3`

## Git Tag

`phase-1-vercel-project-metadata-variables`
