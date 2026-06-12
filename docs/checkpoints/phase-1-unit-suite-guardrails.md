# Checkpoint: phase-1-unit-suite-guardrails

## Phase

Phase 1: bounded verification and production guardrail evidence.

## Objective

Make `phase verify --include-unit-tests` cover the current Phase 1 deployment, scheduler, warehouse, and sync guardrails instead of an older narrower test subset.

## Completed Work

- Moved the bounded Phase 1 unit-test file list into `PHASE1_UNIT_TEST_FILES`.
- Added deployment environment audit, production smoke, GitHub Actions scheduler, and ingestion status tests to the bounded Phase 1 verifier suite.
- Added a focused unit test that locks the bounded suite to the current Phase 1 guardrail files.
- Verified the CLI integration path with `phase verify --include-unit-tests`.

## Changed Files

- `docs/checkpoints/phase-1-unit-suite-guardrails.md`
- `src/cli/index.ts`
- `src/lib/ingestion/phase1UnitSuite.ts`
- `tests/unit/phase1UnitSuite.test.ts`

## Database Migrations

None.

This checkpoint only changes read-only verification evidence and test-suite composition.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/phase1UnitSuite.test.ts tests/unit/cli.test.ts
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes
```

## Verification Result

- Targeted Phase 1 unit-suite and CLI tests passed: 2 files, 5 tests.
- `phase verify --include-unit-tests --format markdown` passed the bounded Phase 1 unit suite:
  - 11 test files passed.
  - 148 tests passed.
  - The embedded command includes `deploymentEnvAudit.test.ts`, `productionSmoke.test.ts`, `githubActionsScheduler.test.ts`, `ingestionStatus.test.ts`, and `syncPull.test.ts`.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 22 files, 214 tests.
- Production build passed and generated the expected app/API route graph.
- GitHub push succeeded for implementation commit `f36e2e1`.
- Manual Vercel production deploy failed because the team is blocked by Vercel fair-use limits.

## Data Verification

- The verifier still runs read-only and does not write cache or Postgres rows.
- Remote and local warehouse comparisons remain blocked until `DATABASE_URL` and `POT_LOCAL_DATABASE_URL` are configured.

## Strategy Test Result

The bounded suite still includes `tests/unit/strategies.test.ts`; broader strategy verification remains part of the full unit suite.

## UI / Browser Verification

No browser UI changed. Build verification is still required before deployment.

## Production Deployment Verification

- Pushed `main` to GitHub with implementation commit `f36e2e1`.
- Pushed tag `phase-1-unit-suite-guardrails-prod`.
- Manual Vercel production deployment for `f36e2e1` did not start:
  - command: `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
  - result: `Your Team exceeded our fair use limits and has been blocked.`
  - Vercel help URL: `http://vercel.link/fair-use`
- Vercel project metadata still reports:
  - project id: `prj_HxYDmM5WcjD71LGHYyh0EPhXuEzs`
  - live: `false`
  - latest deployment: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - latest deployment state: `READY`
- The connected Vercel production deployment has not been updated to `f36e2e1` because of the account/team fair-use block.

## Known Risks

- Expanding the bounded suite increases `phase verify --include-unit-tests` runtime.
- Vercel deployment remains externally blocked by the current team/account fair-use state.
- Phase 1 still requires production `DATABASE_URL`, migrations, remote sync, and local sync after Vercel availability is restored.

## Next Checkpoint

Resolve the Vercel fair-use block, restore project live state, deploy `main`, then rerun `phase verify --include-unit-tests --include-env --include-scheduler` against production.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-1-unit-suite-guardrails-prod`
