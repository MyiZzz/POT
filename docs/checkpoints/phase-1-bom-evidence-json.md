# Checkpoint: phase-1-bom-evidence-json

## Phase

Phase 1: Postgres data foundation and full market ingestion verification.

## Objective

Make CLI evidence JSON parsing robust on Windows. PowerShell `Set-Content -Encoding utf8` can write a UTF-8 BOM, which previously caused `--vercel-evidence-json` to be treated as unreadable JSON.

## Completed Work

- Added a shared CLI JSON parser that strips a leading UTF-8 BOM before calling `JSON.parse`.
- Reused the parser for:
  - `vercel.json`,
  - `.vercel/project.json`,
  - `--vercel-evidence-json`.
- Verified that a PowerShell-written BOM evidence file is parsed correctly.
- Confirmed the Phase 1 report still surfaces `vercel project live: no` and the latest deployment id from the evidence file.

## Changed Files

- `docs/checkpoints/phase-1-bom-evidence-json.md`
- `src/cli/index.ts`

## Database Migrations

None.

This checkpoint only changes local CLI JSON parsing. It does not write Postgres rows, alter schemas, or apply migrations.

## Commands Run

```bash
npm.cmd --silent run cli -- phase verify --include-env --vercel-evidence-json %TEMP%/pot-vercel-evidence-bom.json --format markdown --retry-count 0 --concurrency 2 --timeout-ms 10000
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test -- tests/unit/cli.test.ts tests/unit/deploymentEnvAudit.test.ts tests/unit/phaseVerification.test.ts
npm.cmd --silent test
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown --retry-count 0 --concurrency 2 --timeout-ms 10000
git diff --check
changed-content secret pattern scan
```

## Verification Result

- PowerShell-generated BOM evidence JSON was parsed successfully.
- The real read-only CLI path with `--include-env --vercel-evidence-json` reported:
  - `Deployment environment evidence was read from not configured and GitHub repository MyiZzz/POT`.
  - `vercel project live: no`.
  - latest deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`.
  - latest deployment git sha from the evidence JSON.
- Typecheck passed.
- Lint passed.
- Focused CLI/deployment/Phase tests passed: 3 files, 85 tests.
- Full unit suite passed: 32 files, 360 tests.
- Production build passed.
- Phase 1 verifier with bounded unit evidence completed: 25 passed, 1 warning, 3 blocked.
- Bounded Phase 1 unit evidence passed: 12 files, 240 tests.
- `git diff --check` passed.
- Secret hygiene scan found no sensitive values.

## Remaining Blockers

- Remote sync audit is blocked because `DATABASE_URL` is not configured in this environment.
- Local sync audit is blocked because `POT_LOCAL_DATABASE_URL` is not configured in this environment.
- Protected hourly cron readiness is blocked by missing `CRON_SECRET` or `POE2ARB_REFRESH_SECRET`, and missing `DATABASE_URL`.
- Local runtime readiness is warning because Docker CLI/Compose is not available on PATH.
- Vercel project `pot` remains externally blocked with `live:false`.

## Operational Boundaries

- Did not read or print `.env.local`.
- Did not start Docker or Docker Compose.
- Did not write Postgres rows.
- Did not apply database migrations.
- Did not trigger direct `vercel --prod`.
- Did not send refresh secrets or call protected refresh endpoints.

## Strategy Test Result

No strategy generation, route math, playbook logic, scanner ranking, or backtest simulation changed.

## UI / Browser Verification

`npm.cmd --silent run build` passed for the Next.js app and generated all app routes. No UI layout or browser interaction changed.

## Production Deployment Verification

After pushing this checkpoint, Vercel control-plane checks still showed:

- project id: `prj_HxYDmM5WcjD71LGHYyh0EPhXuEzs`
- project name: `pot`
- project live: `false`
- latest deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
- latest deployment state: `READY`
- latest deployment target: `production`
- deployments after `1781276282318`: `0`

Public runtime check still returned `402 DEPLOYMENT_DISABLED` for `https://pot-puce-seven.vercel.app/api/ingestion`.

## Known Risks

- This checkpoint fixes evidence file parsing, but it does not restore production deployment availability.
- Evidence JSON is still an explicit local artifact; stale evidence can still produce stale conclusions if not regenerated from Vercel.

## Next Checkpoint

Repair missing checkpoint Markdown coverage for recent tags, then continue Phase 1 work that does not require secrets, Docker, or Postgres writes.

## Commit Hash

Implementation commit: `0936007b1d174f15b08267e55f3ef3cd30bf5bf6`

## Git Tag

`phase-1-bom-evidence-json`
