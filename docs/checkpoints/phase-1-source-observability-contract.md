# Checkpoint: phase-1-source-observability-contract

## Phase

Phase 1: Postgres data foundation and full market ingestion verification.

## Objective

Make Phase 1 verification explicitly prove the source observability schema required by `goal.md`: `source_health` must preserve source status, freshness, endpoint, rate-limit, error, and raw JSON evidence; `raw_samples` must preserve hashed source excerpts with endpoint and status-code context.

## Completed Work

- Added a `source_observability_contract` check to Phase 1 verification reports.
- The check inspects migration dry-run SQL for required `source_health` and `raw_samples` tables, primary keys, and audit fields.
- Wired the check into both local and full Phase 1 verifier scopes.
- Added regression coverage for:
  - valid migration SQL passing the source observability contract,
  - broken migration SQL blocking and listing missing source observability fields.

## Changed Files

- `docs/checkpoints/phase-1-source-observability-contract.md`
- `src/lib/ingestion/phase1Verification.ts`
- `tests/unit/phaseVerification.test.ts`

## Database Migrations

None.

This checkpoint only strengthens read-only verifier evidence. It does not write Postgres rows, alter schemas, or apply migrations.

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
  - passed checks: `18`,
  - warnings: `1`,
  - blocked checks: `1`.
- Source observability contract reported:
  - `source_health table: yes`,
  - `source_health required fields: 12`,
  - `source_health missing fields: none`,
  - `source_health primary key: yes`,
  - `source degradation fields: yes`,
  - `raw_samples table: yes`,
  - `raw_samples required fields: 7`,
  - `raw_samples missing fields: none`,
  - `raw_samples primary key: yes`,
  - `raw sample payload fields: yes`.
- The same local verifier run also confirmed:
  - market snapshots: 1134,
  - exchange pairs: 3486,
  - item history rows: 7595,
  - daily market stats: 7595,
  - raw samples: 29,
  - source health rows: 3,
  - poe.ninja secondary comparison groups: 42.

## Operational Boundaries

- Did not read or print `.env.local`.
- Did not start Docker or Docker Compose.
- Did not write Postgres rows.
- Did not apply database migrations.
- Did not trigger a Vercel production deployment because there was no new evidence that the previously recorded fair-use deployment blocker was resolved.
- Confirmed local Vercel linkage remains present through `.vercel/project.json` for project `pot`.

## Strategy Test Result

No strategy generation, route math, playbook logic, scanner ranking, or backtest simulation changed.

## UI / Browser Verification

`npm.cmd run build` passed for the Next.js app and generated all app routes. No browser interaction changed.

## Production Deployment Verification

- Implementation commit `76030f4e46762ebd0b62fb50dfd1443b98e750bb` was created locally.
- Git tag `phase-1-source-observability-contract` points to the implementation commit.
- Git push to `origin/main` is the current update path for the connected Vercel project while direct production deployment is blocked.
- After the fair-use block is resolved, rerun:

```bash
npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes
npm.cmd run cli -- deploy smoke --url https://pot-puce-seven.vercel.app --concurrency 1 --retry-count 1 --retry-delay-ms 250
```

## Known Risks

- This checkpoint proves migration contract coverage, not a live connected Postgres write.
- Local Phase 1 verification remains blocked until the local warehouse connection is configured and audited.
- Local runtime readiness remains a warning while Docker CLI and Docker Compose are unavailable.
- Production remains on the previously successful Vercel deployment until the fair-use block is resolved and a new production deploy is verified.

## Next Checkpoint

Continue Phase 1 by adding stronger connected warehouse evidence, improving production environment proof, or retrying production deploy and smoke verification after Vercel fair-use limits are lifted.

## Commit Hash

Implementation commit: `76030f4e46762ebd0b62fb50dfd1443b98e750bb`

## Git Tag

`phase-1-source-observability-contract`
