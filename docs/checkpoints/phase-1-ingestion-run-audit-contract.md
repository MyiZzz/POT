# Checkpoint: phase-1-ingestion-run-audit-contract

## Phase

Phase 1: Postgres data foundation and full market ingestion verification.

## Objective

Make Phase 1 verification explicitly prove the `ingestion_runs` warehouse audit contract from `goal.md`: run identity, mode/source metadata, status lifecycle, inserted/updated row counts, structured errors, and notes must be present in the migration dry-run before persisted cron/manual/backfill/sync writes are treated as ready.

## Completed Work

- Added an `ingestion_run_audit_contract` check to Phase 1 verification reports.
- The check inspects migration dry-run SQL for the required `ingestion_runs` table and audit fields.
- Wired the check into both local and full Phase 1 verifier scopes.
- Added regression coverage for:
  - valid migration SQL passing the ingestion-run audit contract,
  - broken migration SQL blocking and listing missing audit fields.

## Changed Files

- `docs/checkpoints/phase-1-ingestion-run-audit-contract.md`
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
  - passed checks: `17`,
  - warnings: `1`,
  - blocked checks: `1`.
- Ingestion run audit contract reported:
  - `ingestion_runs table: yes`,
  - `required audit fields: 12`,
  - `missing audit fields: none`,
  - `status lifecycle fields: yes`,
  - `row count fields: yes`,
  - `error json field: yes`.
- The same local verifier run also confirmed:
  - market snapshots: 1134,
  - exchange pairs: 3486,
  - item history rows: 7595,
  - daily market stats: 7595,
  - raw samples: 29,
  - poe.ninja secondary comparison groups: 42.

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

- Implementation commit `299237f801fcb5968aabb2492c53662ad84a522e` was created locally.
- Git tag `phase-1-ingestion-run-audit-contract` points to the implementation commit.
- Vercel production deploy remains blocked by the connected account/team fair-use state.
- After the fair-use block is resolved, rerun:

```bash
npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes
npm.cmd run cli -- deploy smoke --url https://pot-puce-seven.vercel.app --concurrency 1 --retry-count 1 --retry-delay-ms 250
```

## Known Risks

- This checkpoint proves migration contract coverage, not a live connected Postgres write.
- Local Phase 1 verification remains blocked until the local warehouse connection is configured and audited.
- Local runtime readiness remains a warning while Docker CLI and Docker Compose are unavailable.
- Production remains on the previously successful Vercel deployment until the fair-use block is resolved.

## Next Checkpoint

Continue Phase 1 by adding stronger connected warehouse evidence, improving deployment environment proof, or retrying production deploy and smoke verification after Vercel fair-use limits are lifted.

## Commit Hash

Implementation commit: `299237f801fcb5968aabb2492c53662ad84a522e`

## Git Tag

`phase-1-ingestion-run-audit-contract`
