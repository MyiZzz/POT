# Checkpoint: phase-1-secondary-source-comparison

## Phase

Phase 1: Postgres data foundation and full market ingestion verification.

## Objective

Make Phase 1 verification prove that the secondary poe.ninja market source is producing usable cross-source comparison evidence where it overlaps with the primary POE2Scout cache, while keeping poe.ninja degraded-safe and non-blocking when the primary source remains usable.

## Completed Work

- Added optional secondary-source comparison evidence to Phase 1 verification reports.
- Wired the CLI verifier to derive POE2Scout and poe.ninja overlap from the cached market snapshots using the same normalized asset-name plus category key used by market detail source comparisons.
- Added pass, warning, and blocked semantics for secondary comparison health:
  - pass when primary snapshots, secondary snapshots, and overlapping comparison groups are present,
  - warning when primary ingestion is present but the secondary comparison is degraded or empty,
  - blocked when primary ingestion is unavailable.
- Added regression tests for:
  - poe.ninja overlap producing a passing comparison check,
  - degraded poe.ninja comparison producing warning guidance without blocking primary ingestion.

## Changed Files

- `docs/checkpoints/phase-1-secondary-source-comparison.md`
- `src/cli/index.ts`
- `src/lib/ingestion/phase1Verification.ts`
- `tests/unit/phaseVerification.test.ts`

## Database Migrations

None.

This checkpoint does not write Postgres rows, alter schemas, or apply migrations.

## Commands Run

```bash
npm.cmd --silent test -- tests/unit/phaseVerification.test.ts
git diff --check
npm.cmd run typecheck
npm.cmd run lint
npm.cmd --silent test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --include-unit-tests --format json
```

## Verification Result

- Focused Phase 1 verification test passed: 1 file, 25 tests.
- `git diff --check` passed with Windows line-ending warnings only.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 31 files, 335 tests.
- Production build passed.
- Local Phase 1 verification completed read-only with:
  - overall report `ok: false`,
  - passed checks: `16`,
  - warnings: `1`,
  - blocked checks: `1`.
- Secondary source comparison reported:
  - primary source: `poe2scout`,
  - secondary source: `poe_ninja`,
  - secondary health: `ok`,
  - primary snapshots: `1085`,
  - secondary snapshots: `49`,
  - overlapping assets: `42`,
  - source comparison groups: `42`,
  - secondary categories: `currency`, `vaal`,
  - notes: `none`.

## Operational Boundaries

- Did not read or print `.env.local`.
- Did not start Docker or Docker Compose.
- Did not write Postgres rows.
- Did not apply database migrations.
- Did not retry Vercel production deployment because the connected account/team remains blocked by Vercel fair-use limits.

## Strategy Test Result

No strategy generation, route math, playbook logic, scanner ranking, or backtest simulation changed.

## UI / Browser Verification

`npm.cmd run build` passed for the Next.js app and generated all app routes. No browser interaction changed.

## Production Deployment Verification

- Implementation commit `6a6d12c6ce6fa96b409cd207987709a442990859` was created locally.
- Git tag `phase-1-secondary-source-comparison` points to the implementation commit.
- Vercel production deploy remains blocked by the connected account/team fair-use state.
- After the fair-use block is resolved, rerun:

```bash
npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes
npm.cmd run cli -- deploy smoke --url https://pot-puce-seven.vercel.app --concurrency 1 --retry-count 1 --retry-delay-ms 250
```

## Known Risks

- Secondary comparison overlap is based on normalized asset name plus category and can undercount if sources classify the same asset into different categories.
- poe.ninja remains a secondary degraded-safe source; POE2Scout primary ingestion is still the authority for Phase 1 market breadth.
- Local Phase 1 verification remains blocked until the local warehouse connection is configured and audited.
- Local runtime readiness remains a warning while Docker CLI and Docker Compose are unavailable.
- Production remains on the previously successful Vercel deployment until the fair-use block is resolved.

## Next Checkpoint

Continue Phase 1 by resolving local runtime/database configuration, adding stronger connected warehouse evidence, or retrying production deploy and smoke verification after Vercel fair-use limits are lifted.

## Commit Hash

Implementation commit: `6a6d12c6ce6fa96b409cd207987709a442990859`

## Git Tag

`phase-1-secondary-source-comparison`
