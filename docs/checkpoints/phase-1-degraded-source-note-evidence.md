# Checkpoint: phase-1-degraded-source-note-evidence

## Phase

Phase 1: Postgres data foundation and full market ingestion verification.

## Objective

Improve Phase 1 degraded-source observability by making the verifier show the dry-run source notes that explain why an otherwise usable ingestion run is marked degraded. This supports the goal.md requirement that degraded source handling be explicit, auditable, and safe instead of hiding source drift behind a pass/fail status.

## Completed Work

- Added bounded dry-run source-note evidence to the `degraded_source_handling` verifier check.
- Kept the existing pass/block condition unchanged: dry runs still require market snapshots and raw samples.
- Added a unit test proving degraded source notes appear in both check evidence and Markdown output.
- Verified the current live dry run now shows the concrete POE2Scout degradation notes behind the degraded source status.

## Changed Files

- `docs/checkpoints/phase-1-degraded-source-note-evidence.md`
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

- Focused Phase verifier tests passed: 1 file, 29 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 31 files, 353 tests.
- Production build passed.
- Phase 1 verifier with bounded unit evidence completed: 25 passed, 1 warning, 3 blocked.
- Bounded Phase 1 unit evidence passed: 11 files, 233 tests.
- Ingestion dry run remained read-only: 1135 assets, 1135 market snapshots, 3558 exchange pairs, 29 raw samples.
- Latest dry-run snapshot hour: `2026-06-20T21:00:00.000Z`.
- Latest dry-run snapshot hash: `3465357554f88dcb2c195b4dace78273bbed6ff1aa41935a9d9fb946dde95748`.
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

This checkpoint improves local Phase 1 verification evidence. It does not resolve the current Vercel project live-state blocker. After pushing this checkpoint, the connected Vercel project should be inspected again to confirm whether a new deployment was created.

## Known Risks

- Source notes are bounded to the first five dry-run notes to keep the verifier readable.
- The verifier now explains degraded source status more clearly, but it does not itself repair degraded upstream source data.
- Production remains unable to prove runtime freshness while the Vercel deployment is disabled.

## Next Checkpoint

Push `main` and `phase-1-degraded-source-note-evidence`, then rerun Vercel project/deployment inspection. If Vercel remains `live: false`, continue Phase 1 improvements locally while treating deployment as an external account/project state blocker.

## Commit Hash

Implementation commit: `7a6c8ee466a391241012b6a1b020ee95edf2d6de`

## Git Tag

`phase-1-degraded-source-note-evidence`
