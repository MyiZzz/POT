# Checkpoint: phase-1-vercel-control-plane-evidence

## Phase

Phase 1: Postgres data foundation and full market ingestion verification.

## Objective

Make the deployment environment audit able to record Vercel control-plane evidence, not only production `/api/ingestion` runtime evidence. This closes the gap where GitHub `main` can advance while the connected Vercel project does not create a new deployment.

## Completed Work

- Added optional Vercel control-plane evidence parsing to deployment environment audits.
- Added `--vercel-evidence-json path` to:
  - `npm run cli -- deploy env`,
  - `npm run cli -- phase verify --include-env`.
- The evidence parser accepts combined Vercel project/deployment JSON and records:
  - project live state,
  - latest deployment id,
  - latest deployment URL,
  - latest deployment state,
  - latest deployment target,
  - latest deployment creation timestamp,
  - latest deployment Git SHA,
  - latest deployment Git ref,
  - whether latest deployment Git SHA matches the expected local/main SHA.
- Added blockers and action items for:
  - Vercel project not live,
  - latest deployment not ready,
  - latest deployment Git SHA stale or missing,
  - unreadable evidence JSON.
- Added the same evidence fields to Phase 1 verification output.
- Preserved existing behavior when no `--vercel-evidence-json` file is provided: control-plane status remains `unknown` and does not add blockers.

## Changed Files

- `docs/checkpoints/phase-1-vercel-control-plane-evidence.md`
- `src/cli/index.ts`
- `src/lib/ingestion/deploymentEnvAudit.ts`
- `src/lib/ingestion/phase1Verification.ts`
- `tests/unit/cli.test.ts`
- `tests/unit/deploymentEnvAudit.test.ts`
- `tests/unit/phaseVerification.test.ts`

## Database Migrations

None.

This checkpoint only adds read-only deployment evidence handling. It does not write Postgres rows, alter schemas, or apply migrations.

## Commands Run

```bash
npm.cmd test -- tests/unit/deploymentEnvAudit.test.ts tests/unit/phaseVerification.test.ts tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- src tests | Select-String -Pattern "postgres://|sk-[A-Za-z0-9]|ghp_[A-Za-z0-9]|vercel_[A-Za-z0-9]|BEGIN PRIVATE KEY|DATABASE_URL=|CRON_SECRET=|REFRESH_URL="
npm.cmd --silent run cli -- deploy env --url https://pot-puce-seven.vercel.app --format markdown
```

## Verification Result

- Focused deployment/phase/CLI tests passed: 3 files, 82 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 31 files, 344 tests.
- Production build passed.
- `git diff --check` passed.
- Secret hygiene scan found no secret values.
- Real read-only `deploy env` without a control-plane evidence file still behaves as intended:
  - Vercel control-plane section reports `unknown`,
  - no Vercel control-plane blocker is added,
  - current blockers remain `production deployment git sha` and `production ingestion status unavailable`.

## Current Vercel Evidence

Read-only Vercel project checks before this checkpoint push still showed:

- project id: `prj_HxYDmM5WcjD71LGHYyh0EPhXuEzs`
- project name: `pot`
- project live: `false`
- latest deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
- latest deployment state: `READY`
- latest deployment target: `production`
- latest deployment Git SHA: `07a563becc295c98bfe24169713a226ae361996d`
- GitHub remote `main` before this checkpoint: `b7a9fa01ff62c1e3db72ab70873d3bdc9e380b43`

That means the connected Vercel project had not created a new production deployment for the latest pushed `main` commit.

## Operational Boundaries

- Did not read or print `.env.local`.
- Did not start Docker or Docker Compose.
- Did not write Postgres rows.
- Did not apply database migrations.
- Did not trigger direct `vercel --prod`.

## Strategy Test Result

No strategy generation, route math, playbook logic, scanner ranking, or backtest simulation changed.

## UI / Browser Verification

`npm.cmd run build` passed for the Next.js app and generated all app routes. No UI layout or browser interaction changed.

## Production Deployment Verification

This checkpoint improves production deployment verification but does not itself prove Vercel is live. The next `deploy env` run can include a Vercel evidence JSON file and then report both runtime `/api/ingestion` freshness and Vercel control-plane deployment freshness in one artifact.

Expected passing state after Vercel resumes deployments:

```text
project live: yes
latest deployment state: READY
latest deployment target: production
latest deployment git sha in sync: yes
git sha in sync: yes
```

## Known Risks

- The CLI does not directly call the Vercel API; it consumes an explicit evidence JSON file so secret tokens do not become required for normal verification.
- Production still cannot prove runtime Git freshness while `/api/ingestion` is unavailable.
- The Vercel project still appears not live in read-only project evidence.

## Next Checkpoint

Push `main` and `phase-1-vercel-control-plane-evidence`, then rerun Vercel project/deployment inspection. If the project remains `live: false` and no new deployment appears, the next checkpoint should focus on the Vercel account/project live-state blocker rather than application code.

## Commit Hash

Implementation commit: `5133e8da91c06df48b0799f96cd413c53c85fe48`

## Git Tag

`phase-1-vercel-control-plane-evidence`
