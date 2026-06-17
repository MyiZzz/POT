# Phase 1 Checkpoint: Vercel Fair-Use Blocker Detection

Date: 2026-06-18

## Objective

Make Vercel account-level fair-use deployment blocks visible in POT's local production smoke and deployment environment audit reports.

## Changes

- Added a reusable Vercel deployment blocker classifier.
- Kept existing `DEPLOYMENT_DISABLED` detection.
- Added detection for Vercel fair-use limit messages such as `Your Team exceeded our fair use limits and has been blocked.`
- Updated production smoke reports to surface `Vercel fair-use block` as the primary Phase 1 blocker when production endpoints return that platform response.
- Updated deployment environment audit reports to surface the same fair-use blocker and recovery action item from production HTTP evidence.
- Added regression tests for fair-use blocked production smoke and deployment environment audit output.

## Files Changed

- `src/lib/ingestion/deploymentHttpStatus.ts`
- `src/lib/ingestion/deploymentEnvAudit.ts`
- `src/lib/ingestion/productionSmoke.ts`
- `tests/unit/deploymentEnvAudit.test.ts`
- `tests/unit/productionSmoke.test.ts`
- `docs/checkpoints/phase-1-vercel-fair-use-blocker-detection.md`

## Database Migrations

None.

## Verification

Focused checks:

- `npm.cmd --silent test -- tests/unit/productionSmoke.test.ts tests/unit/deploymentEnvAudit.test.ts`
  - Passed: 2 files, 20 tests.

Baseline checks:

- `git diff --check`
  - Passed. Windows CRLF conversion warnings only.
- `npm.cmd run typecheck`
  - Passed.
- `npm.cmd run lint`
  - Passed.
- `npm.cmd --silent test`
  - Passed: 31 files, 331 tests.
- `npm.cmd run build`
  - Passed.

Phase verifier:

- `npm.cmd --silent run cli -- phase verify --local-only --refresh-cache --include-unit-tests --format json`
  - Result: `ok=false`, scope `local`.
  - Passed checks: 16.
  - Warnings: 1, `local_runtime_readiness`.
  - Blocked: 1, `local_sync_audit`.
  - Remaining warning/blocker are external local Docker runtime and local warehouse configuration issues.

## Operational Boundaries

- Did not open or print `.env.local`.
- Did not start Docker.
- Did not run Postgres writes.
- Did not apply migrations.
- Did not rerun Vercel deployment, because the prior Vercel CLI attempt already returned the account-level fair-use block.

## Remaining Blocker

Vercel production deployment remains blocked until the Vercel team/account fair-use block is resolved. After that, rerun:

```bash
npx.cmd --yes vercel@latest deploy --prod --yes --scope team_5aWFAdUVfBO7QK0QBzdN4Bmm
```

Then verify the deployment through:

```bash
npm.cmd --silent run cli -- deploy smoke --url https://pot.vercel.app --format json
```

## Commit

- Code commit: `0d8c3b9d36d03e16f3ee7e550897c22c09539f60`
- Tag: `phase-1-vercel-fair-use-blocker-detection`
