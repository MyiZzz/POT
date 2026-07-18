# Sites Showcase Checkpoint — 2026-07-18

## Scope

- Added an isolated, read-only POT product tour under `site/` for Codex Sites.
- Kept the existing Next.js application, routes, strategy math, cache, and database behavior unchanged.
- Used no Vercel deployment, D1, R2, Postgres, refresh endpoint, or live market call in the showcase.

## Size

- `src`: 32,730 lines / 30,694 non-empty lines before and after; delta 0.
- `tests`: 20,383 lines before and after; delta 0.
- `site` tracked source and lockfile: 15,848 lines before the Sites project id was added.
- Social preview asset: 1.5 MB.

## Files and cuts

- Added the standalone Vinext/Cloudflare Worker build, one page, one stylesheet, one SSR smoke test, and Sites metadata.
- Added root TypeScript and ESLint exclusions so the independently verified `site/` project is not compiled or linted twice.
- Removed the generated starter skeleton, authentication, D1/Drizzle examples, starter SVGs, Tailwind/PostCSS, and unused persistence dependencies before checkpointing.

## Candidate ledger

| Candidate | Safety evidence | Delta/result |
| --- | --- | --- |
| Isolated static Sites surface | No imports from root `src`, no API routes, and no storage bindings | Done; new `site/` project |
| Reuse full POT dashboard | Dashboard reads file/Blob cache and remote/local Postgres; refresh auth has non-Vercel development behavior | Blocked; would change runtime and security boundaries |
| Add D1/R2 persistence | The requested first version is read-only and has no durable state | Deferred; add only when live hosted data is explicitly requested |
| Keep starter auth/database scaffolding | No caller and no v1 capability requires it | Deleted before commit |

## Verification

- `npm --prefix site ci --ignore-scripts --prefer-offline --no-audit --no-fund`: pass.
- `npm --prefix site run lint`: pass.
- `npm --prefix site test`: pass, 1/1 SSR smoke test; final build plus test took 1.82 s.
- `npm --prefix site exec tsc -- --noEmit --incremental false`: pass.
- Built output contains `dist/server/index.js` and `dist/.openai/hosting.json`.
- Sensitive-boundary scan found no database URL, Blob/cron secret, local path, or refresh API marker in `site/app` or production `site/dist`.
- `npm run typecheck`: pass.
- `npm run lint`: pass after excluding the independently linted `site/` project.
- `npm test`: pass, 40 files / 547 tests; 38.14 s.
- `npm run build`: pass; 6.83 s.
- `npm run cli -- phase verify --local-only --include-unit-tests --format markdown`: command passed, but report remained `ok: no` with 19 passed, 2 warnings, and 7 blocked checks because POE2Scout returned 404 and the existing cache/local warehouse are stale. No cache or database rows were written.
- Independent agent review found no P0–P2 blocker after removing unused Worker bindings and tightening public copy.

## Risks and next cut

- This checkpoint proves only the isolated read-only showcase, not the full hosted POT runtime.
- Live refresh, APIs, scheduled ingestion, and cloud persistence remain intentionally outside this Sites version.
- Next step: commit and push the exact validated source, package the same commit, then deploy it with owner-only Sites access.
