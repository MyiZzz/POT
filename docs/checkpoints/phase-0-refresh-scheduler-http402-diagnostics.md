# Checkpoint: Phase 0 Refresh Scheduler HTTP 402 Diagnostics

- checkpoint name: phase-0-refresh-scheduler-http402-diagnostics
- phase: Phase 0 - Deployment Evidence
- created at: 2026-06-22T08:37:13+08:00
- implementation commit: 474b29599c00803f00c9e4a41d2eda46a0cbf1c6
- git tag: phase-0-refresh-scheduler-http402-diagnostics

## Objective

Make the GitHub Actions hourly refresh fallback report production availability failures as actionable deployment evidence when Vercel returns HTTP 402 from the protected refresh route.

## Baseline Evidence

- Recent `Refresh Market Cache` workflow runs were failing.
- Run `27921186387` failed in `Refresh production cache`.
- `CRON_SECRET` and `REFRESH_URL` were present in GitHub Actions logs and masked by GitHub.
- The production refresh request returned HTTP 402 with body text `Payment required`.
- Vercel project `pot` still reported `live: false`.
- Latest Vercel deployment remained `dpl_44n5Xay2NJ62xiQvkdkArvSwduta` on commit `07a563becc295c98bfe24169713a226ae361996d`.

## Completed Work

- Replaced bare `test -n` checks in `.github/workflows/refresh-market-cache.yml` with explicit missing-secret diagnostics.
- Added an HTTP 402 branch for cache refresh failures that points to Vercel project/account live state.
- Added an HTTP 402 branch for required persistence verification that keeps warehouse evidence from being misread while Vercel is unavailable.
- Updated deployment docs with the HTTP 402 scheduler recovery interpretation.
- Added regression assertions that keep the workflow diagnostics and docs in place.

## Changed Files

- `.github/workflows/refresh-market-cache.yml`
- `docs/deployment.md`
- `tests/unit/vercelConfig.test.ts`
- `docs/checkpoints/phase-0-refresh-scheduler-http402-diagnostics.md`

## Database Migrations

- None.
- No Postgres writes were performed.
- Docker/Compose was not started.
- No production refresh request was triggered by this checkpoint.

## Commands Run

```powershell
gh run view 27921186387 --repo MyiZzz/POT --log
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

This checkpoint improves scheduler diagnostics only. It does not restore Vercel project/account availability and does not create a new Vercel deployment.

Expected next scheduler behavior:

- Missing `CRON_SECRET` or `REFRESH_URL` now fails with an explicit missing-secret message.
- HTTP 402 cache refresh failures now state that Vercel project/account live state must be restored before rerunning the scheduler.
- HTTP 402 required-persistence failures now state that warehouse verification is not meaningful until Vercel availability is restored.

## Known Risks

- Vercel still reports project `live: false`.
- Latest Vercel deployment remains on old commit `07a563becc295c98bfe24169713a226ae361996d`.
- The scheduler still cannot refresh production while the Vercel project/account returns HTTP 402.
- Production Phase 1 warehouse completion still requires `DATABASE_URL` and migration/audit evidence.

## Next Checkpoint

- Restore Vercel project/account live state, rerun `Refresh Market Cache`, then verify cache freshness and production smoke from the live deployment.
