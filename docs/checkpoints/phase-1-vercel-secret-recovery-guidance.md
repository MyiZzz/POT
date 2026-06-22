# Checkpoint: phase-1-vercel-secret-recovery-guidance

## Phase

Phase 1: Postgres Data Foundation

## Objective

Make the deployment environment audit more directly actionable when GitHub Actions cannot deploy to Vercel because the required Vercel deployment secrets are missing.

## Completed Work

- Added linked Vercel `orgId` and `projectId` recovery guidance to deployment audit action items when `VERCEL_ORG_ID` or `VERCEL_PROJECT_ID` is missing.
- Kept `VERCEL_TOKEN` guidance value-free: the audit tells the operator to create and set a token, but does not print or infer token values.
- Preserved failed workflow diagnosis for missing Vercel deploy secrets.
- Documented the `gh secret set` recovery commands with placeholders in the deployment guide.

## Changed Files

- `src/lib/ingestion/deploymentEnvAudit.ts`
- `tests/unit/deploymentEnvAudit.test.ts`
- `docs/deployment.md`
- `docs/checkpoints/phase-1-vercel-secret-recovery-guidance.md`

## Database Migrations

None.

## Commands Run

```bash
npm.cmd test -- --run tests/unit/deploymentEnvAudit.test.ts
npm.cmd run typecheck
npm.cmd --silent run cli -- deploy env --url https://pot-puce-seven.vercel.app --repo MyiZzz/POT --include-failure-log --format csv
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

## Verification Result

- Focused deployment environment audit tests passed: 1 file, 15 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Real deployment environment audit reported latest failed deploy run `27983857817`, classified `missing_vercel_deploy_secrets`, and included action items for:
  - creating and setting `VERCEL_TOKEN` without printing a token value,
  - setting `VERCEL_ORG_ID` to the linked Vercel org id,
  - setting `VERCEL_PROJECT_ID` to the linked Vercel project id.
- Lint passed with `eslint . --max-warnings=0`.
- Full test suite passed: 33 files, 397 tests.
- Production build passed and generated all current app and API routes.

## Strategy Test Result

Not applicable. This checkpoint only changes deployment environment audit recovery guidance.

## UI/Browser Verification

Not applicable. No UI route changed.

## Known Risks

- This does not create or set GitHub repository secrets.
- This does not restore the Vercel project live state.
- The deployment workflow will continue to fail until `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` are configured in GitHub.

## Next Checkpoint

Rerun the deployment environment audit after the GitHub Vercel deploy secrets are configured, then verify the next push reaches Vercel build/deploy.

## Commit Hash

Code checkpoint commit: `d3c54959496e08f66934b164160bdeac1fc5f583`

## Git Tag

`phase-1-vercel-secret-recovery-guidance`
