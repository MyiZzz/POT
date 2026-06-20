# Checkpoint: phase-1-deployment-git-freshness

## Phase

Phase 1: Postgres data foundation and full market ingestion verification.

## Objective

Make the production ingestion status and deployment environment audit able to prove whether the connected Vercel deployment is running the expected Git commit. This keeps the "push main, then verify Vercel" workflow machine-checkable instead of relying only on Vercel deployment history.

## Completed Work

- Added public deployment metadata to `/api/ingestion`:
  - provider: `vercel` or `local`,
  - Vercel environment,
  - Vercel deployment URL,
  - Git commit SHA,
  - Git commit ref.
- Kept commit messages out of the public status payload to avoid exposing unnecessary private-repo context.
- Added deployment fields to ingestion Markdown and CSV reports.
- Added deployment Git freshness checks to `deploy env`.
- Added `--expected-git-sha` to `deploy env` and `phase verify --include-env`.
- Made the CLI default `--expected-git-sha` to the current local `git rev-parse HEAD` when the flag is omitted.
- Added Phase 1 verification evidence for expected SHA, observed SHA, observed ref, sync state, and missing deployment requirements.
- Added unit coverage for:
  - Vercel env metadata extraction,
  - ingestion API deployment metadata,
  - Markdown and CSV deployment output,
  - short-vs-full Git SHA prefix matching,
  - stale production deployment blockers,
  - Phase 1 verifier propagation of stale deployment evidence.

## Changed Files

- `docs/checkpoints/phase-1-deployment-git-freshness.md`
- `src/cli/index.ts`
- `src/lib/ingestion/deploymentEnvAudit.ts`
- `src/lib/ingestion/phase1Verification.ts`
- `src/lib/ingestion/status.ts`
- `src/lib/reports/csv.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/deploymentEnvAudit.test.ts`
- `tests/unit/ingestionApi.test.ts`
- `tests/unit/ingestionStatus.test.ts`
- `tests/unit/ingestionStatusInputs.test.ts`
- `tests/unit/phaseVerification.test.ts`

## Database Migrations

None.

This checkpoint only adds read-only deployment metadata and verifier evidence. It does not write Postgres rows, alter schemas, or apply migrations.

## Commands Run

```bash
npm.cmd test -- tests/unit/ingestionStatus.test.ts tests/unit/ingestionApi.test.ts tests/unit/ingestionStatusInputs.test.ts tests/unit/deploymentEnvAudit.test.ts tests/unit/phaseVerification.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- deploy env --url https://pot-puce-seven.vercel.app --format markdown
git diff --check
git diff -- .gitignore
git diff -- src tests | Select-String -Pattern "postgres://|sk-[A-Za-z0-9]|ghp_[A-Za-z0-9]|vercel_[A-Za-z0-9]|BEGIN PRIVATE KEY|DATABASE_URL=|CRON_SECRET=|REFRESH_URL="
```

## Verification Result

- Focused deployment and ingestion tests passed: 5 files, 49 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 31 files, 341 tests.
- Production build passed.
- `git diff --check` passed.
- `.gitignore` was unchanged.
- Secret hygiene scan found only Vercel environment variable names and dummy test SHAs; no secret values were added.
- Read-only deployment environment audit ran against `https://pot-puce-seven.vercel.app` after the implementation commit:
  - expected Git SHA: `418a508084032d38568d017e972c5d48ab3f7216`,
  - observed Git SHA: unavailable,
  - observed Git ref: unavailable,
  - Git SHA in sync: no,
  - blockers: `production deployment git sha`, `production ingestion status unavailable`,
  - Vercel project linked: yes,
  - Vercel project id: `prj_HxYDmM5WcjD71LGHYyh0EPhXuEzs`,
  - Vercel org id: `team_5aWFAdUVfBO7QK0QBzdN4Bmm`,
  - Vercel cron `/api/cron/refresh` configured on `0 * * * *`,
  - GitHub secrets `CRON_SECRET` and `REFRESH_URL` present by name,
  - GitHub variable `REQUIRE_POSTGRES_REFRESH` still missing.

## Operational Boundaries

- Did not read or print `.env.local`.
- Did not start Docker or Docker Compose.
- Did not write Postgres rows.
- Did not apply database migrations.
- Did not trigger direct `vercel --prod`.
- Used Git push as the update path for the connected Vercel project.

## Strategy Test Result

No strategy generation, route math, playbook logic, scanner ranking, or backtest simulation changed.

## UI / Browser Verification

`npm.cmd run build` passed for the Next.js app and generated all app routes. No UI layout or browser interaction changed.

## Production Deployment Verification

- The local Vercel project link is present for project `pot`.
- The new deployment audit can now prove a stale or unobservable production Git commit once `/api/ingestion` is reachable from production.
- The production URL currently does not return observable ingestion deployment metadata from the CLI audit, so production freshness remains blocked until a new live deployment can serve `/api/ingestion`.
- After pushing this checkpoint, rerun:

```bash
npm.cmd --silent run cli -- deploy env --url https://pot-puce-seven.vercel.app --format markdown
```

Expected passing condition after Vercel picks up the pushed `origin/main` commit:

```text
observed git sha: <current origin/main sha>
git sha in sync: yes
```

Post-push Vercel check after pushing commit `5fea1df3c3e1bd8488621e8b3aa0be70cfa3cf33` and tag `phase-1-deployment-git-freshness`:

- GitHub remote `main`: `5fea1df3c3e1bd8488621e8b3aa0be70cfa3cf33`
- GitHub remote tag `phase-1-deployment-git-freshness`: `418a508084032d38568d017e972c5d48ab3f7216`
- Vercel project `pot` still reports `live: false`.
- Latest Vercel production deployment remains `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`.
- Latest Vercel production deployment Git SHA remains `07a563becc295c98bfe24169713a226ae361996d`.
- No new Vercel deployment for pushed commit `5fea1df3c3e1bd8488621e8b3aa0be70cfa3cf33` appeared in the deployment list after a short poll.

## Known Risks

- The checker depends on Vercel's standard Git environment variables being available in the production runtime.
- Production currently cannot prove freshness because `/api/ingestion` is unavailable from the CLI audit.
- `REQUIRE_POSTGRES_REFRESH` remains missing, so GitHub Actions persistence enforcement is not yet active.
- Cloud database readiness is still blocked until `DATABASE_URL` is configured and migrations are applied in production.

## Next Checkpoint

Investigate why the connected Vercel project did not create a new deployment for the pushed `main` commit, or retry direct production deployment only after the Vercel live/account blocker is resolved.

## Commit Hash

Implementation commit: `418a508084032d38568d017e972c5d48ab3f7216`

## Git Tag

`phase-1-deployment-git-freshness`
