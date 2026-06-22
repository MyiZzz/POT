# Checkpoint: Phase 0 Vercel Deployment Evidence

- checkpoint name: phase-0-vercel-deployment-evidence
- phase: Phase 0 - Deployment Evidence
- created at: 2026-06-22T08:08:42+08:00
- baseline commit: eaa4d59
- git tag: phase-0-vercel-deployment-evidence

## Objective

Verify whether the current repository state can be deployed to the connected Vercel project and record exact evidence when deployment is blocked outside the application code.

## Baseline State

- local branch: `main`
- local HEAD: `eaa4d5971fd55a3c72f1032d38a73000cfefc668`
- Vercel project: `pot`
- Vercel project id: `prj_HxYDmM5WcjD71LGHYyh0EPhXuEzs`
- Vercel team id: `team_5aWFAdUVfBO7QK0QBzdN4Bmm`
- `.vercel/project.json` exists locally and points to the same project/team.

## Pre-Deployment Verification

```powershell
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --format json
git ls-files
git check-ignore -v .env.local
git check-ignore -v .env
git ls-files | Select-String -Pattern '(^|/)\.env($|\.|/)'
```

## Pre-Deployment Result

- Production build passed locally with Next.js 16.2.7 and generated 17 static pages.
- Local phase verifier exited 0 and reported:
  - `pass=24`
  - `warning=2`
  - `blocked=1`
- The known blocked item is local sync audit configuration: `POT_LOCAL_DATABASE_URL` is not configured.
- The known warnings are local runtime readiness and unit-test evidence not included in that verifier run.
- `.env` and `.env.local` are ignored by `.gitignore`.
- `.env.local` was not read.
- Tracked env/config files are limited to documented examples and deploy config such as `.env.example` and `vercel.json`.
- A high-confidence tracked-file secret scan found no AWS, Google, OpenAI, Slack, GitHub, Vercel token, or private-key patterns.

## Existing Vercel State Before Direct Deploy Attempt

- project `live`: `false`
- latest deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
- latest deployment URL: `pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
- latest deployment state: `READY`
- latest deployment target: `production`
- latest deployment commit: `07a563becc295c98bfe24169713a226ae361996d`
- no deployment was present for local HEAD `eaa4d5971fd55a3c72f1032d38a73000cfefc668`.

## Direct Deployment Attempt

The Vercel MCP deployment tool did not create a deployment. It returned instructions to run the Vercel CLI from the linked project root.

Global `vercel` was not installed. A temporary CLI invocation was available through npm:

```powershell
npm.cmd exec --yes --package vercel@latest -- vercel --version
```

Result:

- Vercel CLI version: `54.14.5`

The production deployment command was then attempted:

```powershell
npm.cmd exec --yes --package vercel@54.14.5 -- vercel deploy --prod --yes --scope team_5aWFAdUVfBO7QK0QBzdN4Bmm
```

Result:

- No deployment was created.
- The CLI failed before build/upload while loading the Vercel user.
- Error summary: `request to https://vercel.com/.well-known/openid-configuration failed`; the client socket disconnected before the secure TLS connection was established.

## CLI Network/Auth Diagnostics

```powershell
curl.exe -I --max-time 30 https://vercel.com/.well-known/openid-configuration
node -e "fetch('https://vercel.com/.well-known/openid-configuration')..."
curl.exe -I --max-time 30 https://api.vercel.com/v2/user
```

Results:

- `curl` to `vercel.com/.well-known/openid-configuration` failed with Schannel TLS handshake failure.
- Node `fetch` to the same OIDC URL failed.
- `api.vercel.com` was reachable from the same shell and returned an HTTP response.
- `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` were not set in the shell.
- `$HOME\.vercel\auth.json` was not present.

## Interpretation

The application build is not the blocker. The direct deploy path is blocked by local CLI authentication/network prerequisites: there is no local Vercel token/cache, and the CLI cannot complete OIDC discovery from this shell session.

## Post-Push Verification

The first checkpoint commit was pushed to `origin/main`:

- commit: `ecbd10e1ea82fc0fc79bf53c8eec3db40cd21709`
- message: `Record Vercel deployment evidence checkpoint`

Vercel deployment polling was performed immediately after the push, again after 30 seconds, and again after another 60 seconds.

Observed result:

- no new deployment appeared after `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
- project `live` remained `false`
- latest deployment remained `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
- latest deployment commit remained `07a563becc295c98bfe24169713a226ae361996d`
- no deployment was observed for commit `ecbd10e1ea82fc0fc79bf53c8eec3db40cd21709`

Interpretation:

- GitHub `origin/main` push succeeded.
- The connected Vercel Git integration did not create a deployment during the observed polling window.
- Combined with the direct CLI blocker, the remaining deployment blocker is Vercel connection/authentication state rather than application build output.

## Database Migrations

- None.
- No Postgres writes were performed.
- Docker/Compose was not started.

## Known Risks

- Direct production deployment was attempted but not completed.
- Git-triggered deployment did not occur during post-push polling.
- The project still needs local database configuration for the local sync audit verifier item.
