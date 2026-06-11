# Checkpoint: phase-4-dashboard-quant-leaders

## Phase

Phase 4: Long-term quant signal engine.

## Objective

Surface long-term quant leaders directly on the first-screen dashboard so Watch, Accumulate Candidate, and Avoid / Distribution Risk signals are visible without opening the dedicated `/quant` page.

## Completed Work

- Added dashboard leader grouping for Accumulate Candidate, Watch, and Avoid / Distribution Risk signal labels.
- Ranked Accumulate and Watch leaders by higher quant score.
- Ranked Avoid leaders by stronger downside pressure, where lower display score represents stronger distribution risk for the existing signal formulas.
- Rendered the leader groups on `/` and `/dashboard` above the existing momentum/reversion/volume alert table.
- Kept the panel dense and console-style, with asset links, family/category context, score, and the first explainability reason.
- Added responsive dashboard-specific leader layout to avoid squeezing three mover columns into the narrow right-side panel.
- Added unit coverage for leader grouping, per-label limits, and Avoid ordering.

## Changed Files

- `docs/checkpoints/phase-4-dashboard-quant-leaders.md`
- `src/app/globals.css`
- `src/app/page.tsx`
- `src/lib/dashboard.ts`
- `tests/unit/dashboard.test.ts`

## Runtime Data Updated

No runtime market data was intentionally changed by this checkpoint.

## Database Migrations

None.

This checkpoint reads the existing local/Blob market state and does not change warehouse schema or persistence behavior.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/dashboard.test.ts
npm.cmd --silent run typecheck
npm.cmd --silent run lint
npm.cmd --silent test
npm.cmd --silent run build
git diff --check
git grep -n -I -E "(DATABASE_URL|POSTGRES_|VERCEL_TOKEN|xox[baprs]-|sk-[A-Za-z0-9_-]{20,}|BEGIN (RSA|OPENSSH|EC|DSA) PRIVATE KEY)" -- ':!node_modules' ':!.next' ':!coverage' ':!docs/checkpoints'
```

## Verification Result

- Targeted dashboard tests passed: 1 file, 5 tests.
- Full unit suite passed: 16 files, 160 tests.
- Typecheck passed.
- Lint passed.
- Production build passed and generated all current app/API routes, including `/`, `/dashboard`, `/quant`, `/backtest`, `/market`, `/scanner`, and `/sources`.
- `git diff --check` passed.
- Secret scan found only documented environment variable names and placeholders.

## Strategy Test Result

Existing short-term strategy, market, quant, refresh, source, and database tests passed as part of the full suite. This checkpoint does not change strategy ranking or trade execution math.

## UI / Browser Verification

Local production server verification used `POE2ARB_STORAGE=file` to avoid local `.env.local` Blob cache latency during smoke checks.

HTTP verification result:

```text
SMOKE_OK url=http://127.0.0.1:3025/ status=200 seconds=16.92 checked=Long-term quant leaders|Accumulate leaders|Watch movers|Avoid risks
```

The smoke check covered `/` and confirmed the new dashboard leader panel renders in production mode.

## Known Risks

- Dashboard quant leaders still use available file/Blob cache history until the cloud warehouse is configured.
- Avoid ordering is aligned with current signal formulas where lower raw score represents stronger downside or distribution risk; if future families invert that meaning, the helper should be adjusted with family-specific severity.
- Local production smoke needs `POE2ARB_STORAGE=file` on this machine because `.env.local` can route cache reads through Blob storage and make local requests slow.
- Phase 1 production readiness remains blocked by external requirements: `DATABASE_URL`, remote/local sync configuration, and hourly Vercel cron plan support.

## Next Checkpoint

Continue Phase 4 by adding richer quant leader filters or warehouse-backed signal persistence once Cloud Postgres credentials are configured.

## Commit Hash

Recorded by the git commit for this checkpoint.

## Git Tag

`phase-4-dashboard-quant-leaders-prod`
