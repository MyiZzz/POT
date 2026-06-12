# Checkpoint: phase-4-quant-label-outcomes

## Phase

Phase 4: quant dashboard historical bucket behavior.

## Objective

Show Watch / Accumulate Candidate / Avoid / Experimental bucket backtest behavior directly on the `/quant` research dashboard, alongside the existing current bucket counts and family replay table.

## Completed Work

- Added a `Backtest labels` table to `/quant`.
- The table shows each research label bucket with evaluated trade count, win rate, median return, and false-positive proxy.
- Renamed the adjacent historical family table heading to `T+1 family outcomes` to distinguish family and label replay.
- Kept quant signal generation, quant backtest calculations, APIs, CSV exports, and Markdown exports unchanged.

## Changed Files

- `docs/checkpoints/phase-4-quant-label-outcomes.md`
- `src/app/quant/page.tsx`

## Database Migrations

None.

This checkpoint only changes rendered quant dashboard UI.

## Commands Run

```bash
npm.cmd --silent run typecheck
npm.cmd --silent test -- tests/unit/quantSignals.test.ts
npm.cmd --silent test
npm.cmd --silent run lint
npm.cmd --silent run build
npm.cmd --silent run cli -- phase verify --include-unit-tests --format markdown
npm.cmd run start -- --hostname 0.0.0.0 --port 4173
Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:4173/quant" -TimeoutSec 30
npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes
npm.cmd exec --package vercel@54.9.1 -- vercel inspect https://pot-puce-seven.vercel.app
```

## Verification Result

- Typecheck passed.
- Targeted quant signal tests passed: 1 file, 21 tests.
- Full unit suite passed: 22 files, 225 tests.
- Lint passed.
- Production build passed and generated `/quant`.
- `phase verify --include-unit-tests --format markdown` completed read-only verification:
  - overall report `ok: no` because remote sync, local sync, and protected cron readiness remain blocked by missing environment configuration.
  - local cache freshness is still warning because the ignored local cache is stale.
  - bounded Phase 1 unit suite passed: 11 files, 156 tests.

## Data Verification

- No cache files or Postgres rows were written.
- The quant page still reads from the existing market state and quant backtest data paths.

## Strategy Test Result

No strategy generation, ranking, persistence, or execution-playbook logic changed in this checkpoint.

## UI / Browser Verification

- Restarted local production preview on `http://localhost:4173/`.
- `GET /quant` returned HTTP 200.
- The rendered HTML included:
  - `Backtest labels`,
  - `Bucket outcomes`,
  - `Accumulate Candidate`,
  - `False+`.

## Production Deployment Verification

- Implementation commit `c35335c2d754359b08af7274bc1850cb8bcdd745` was pushed to `origin/main`.
- Git tag `phase-4-quant-label-outcomes-prod` was pushed.
- Manual production deploy command was attempted:
  - `npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes`
- Vercel deployment is externally blocked:
  - `reason: deploy_failed`
  - `Error: Your Team exceeded our fair use limits and has been blocked.`
  - `Learn More: http://vercel.link/fair-use`
- Production alias inspection still points to the previous ready deployment:
  - alias: `https://pot-puce-seven.vercel.app`
  - deployment id: `dpl_44n5Xay2NJ62xiQvkdkArvSwduta`
  - deployment url: `https://pot-c3siblqms-weiliangzeng03-9504s-projects.vercel.app`
  - created: `Fri Jun 12 2026 22:58:02 GMT+0800`

## Known Risks

- The change is display-only and should not affect API consumers or exported reports.
- Production Vercel deployment is still expected to remain externally blocked until the current team/account fair-use issue is resolved.

## Next Checkpoint

Continue tightening Phase 4 quant/backtest research UI behavior or resolve the external Vercel/Postgres environment blockers.

## Commit Hash

`c35335c2d754359b08af7274bc1850cb8bcdd745`

## Git Tag

`phase-4-quant-label-outcomes-prod`
