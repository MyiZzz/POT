# Checkpoint: phase-1-dry-run-failure-note-evidence

## Phase

Phase 1: Postgres data foundation and full market ingestion verification.

## Objective

Make Phase 1 verification reports self-diagnosing when ingestion dry-run evidence is incomplete. A transient POE2Scout run can lose exchange pair evidence; the `ingestion_dry_run` check should expose bounded dry-run notes directly instead of only telling the operator to run another command.

## Completed Work

- Added bounded dry-run note evidence formatting to the Phase verifier.
- Updated `ingestion_dry_run` evidence to include dry-run notes only when the check is blocked.
- Reused the same bounded note formatter for degraded-source evidence.
- Added a regression test for exchange-pair loss where `ingestion_dry_run` includes SnapshotPairs failure notes in the report.

## Changed Files

- `docs/checkpoints/phase-1-dry-run-failure-note-evidence.md`
- `src/lib/ingestion/phase1Verification.ts`
- `tests/unit/phaseVerification.test.ts`

## Database Migrations

None.

This checkpoint only changes verifier evidence formatting and unit tests. It does not write Postgres rows, alter schemas, or apply migrations.

## Commands Run

```bash
npm.cmd test -- tests/unit/phaseVerification.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
git diff --check
git diff --unified=0 -- . ':!package-lock.json' | Select-String -Pattern '^\+.*(postgres://|postgresql://|sk-[A-Za-z0-9]|ghp_[A-Za-z0-9]|vercel_[A-Za-z0-9]|BEGIN PRIVATE KEY|DATABASE_URL=|CRON_SECRET=|REFRESH_URL=)'
```

## Verification Result

- Focused Phase verifier tests passed: 1 file, 30 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 31 files, 354 tests.
- Production build passed.
- Phase 1 verifier with bounded unit evidence completed: 25 passed, 1 warning, 3 blocked.
- Bounded Phase 1 unit evidence passed: 11 files, 234 tests.
- Ingestion dry run remained read-only: 1135 assets, 1135 market snapshots, 3670 exchange pairs, 29 raw samples.
- Raw sample source coverage: `poe2scout:27`, `poe_ninja:1`, `poe2db:1`.
- Latest dry-run snapshot hour: `2026-06-21T18:00:00.000Z`.
- Latest dry-run snapshot hash: `9c1081ff86166854139ad6c96d1cede5b872e31bae971c35c3bc5c94523577a1`.
- `git diff --check` passed.
- Added-line secret hygiene scan found no secret values.

## Current Vercel Evidence

The most recent read-only Vercel project checks before this checkpoint still showed an external project/live-state blocker, not an application build failure:

- project id: `prj_HxYDmM5WcjD71LGHYyh0EPhXuEzs`
- project name: `pot`
- project live: `false`
- latest deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
- latest deployment state: `READY`
- latest deployment target: `production`
- public `/api/ingestion` response: `402 DEPLOYMENT_DISABLED`
- deployments after `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`: none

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

This checkpoint improves local Phase 1 failure diagnostics. It does not resolve the current Vercel project live-state blocker. After pushing this checkpoint, the connected Vercel project should be inspected again to confirm whether a new deployment was created.

## Known Risks

- Dry-run notes are bounded to keep the report readable.
- The verifier now exposes transient source failure notes, but it does not prevent upstream source failures.
- Production remains unable to prove runtime freshness while the Vercel deployment is disabled.

## Next Checkpoint

Push `main` and `phase-1-dry-run-failure-note-evidence`, then rerun Vercel project/deployment inspection. If Vercel remains `live: false`, continue Phase 1 improvements locally while treating deployment as an external account/project state blocker.

## Commit Hash

Implementation commit: `26f2e3fe648270c28ccb6e4933e7f127ee64c538`

## Git Tag

`phase-1-dry-run-failure-note-evidence`
