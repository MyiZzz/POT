# Checkpoint: phase-1-strategy-research-contract

## Phase

Phase 1: Postgres data foundation and full market ingestion verification.

## Objective

Make Phase 1 verification explicitly prove the strategy research warehouse contracts from `goal.md`: `strategy_runs`, `strategies`, `strategy_edges`, and `strategy_playbooks` must preserve run membership, baseline and experimental counts, strategy family/ranking fields, route edges, playbooks, abort conditions, and JSON payloads before Phase 2 strategy persistence is treated as ready.

## Completed Work

- Added a `strategy_research_contract` check to Phase 1 verification reports.
- The check inspects table-scoped migration dry-run SQL for required strategy run, strategy, edge, and playbook tables and fields.
- The check also verifies the follow-up `run_id` membership migration and index on `strategies`.
- Wired the check into both local and full Phase 1 verifier scopes.
- Added regression coverage for:
  - valid migration SQL passing the strategy research contract,
  - broken migration SQL blocking and listing missing strategy persistence fields.

## Changed Files

- `docs/checkpoints/phase-1-strategy-research-contract.md`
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
  - passed checks: `22`,
  - warnings: `1`,
  - blocked checks: `1`.
- Strategy research contract reported:
  - `strategy_runs table: yes`,
  - `strategy run fields: 7`,
  - `missing strategy run fields: none`,
  - `strategies table: yes`,
  - `strategy fields: 9`,
  - `missing strategy fields: none`,
  - `strategy_edges table: yes`,
  - `strategy edge fields: 7`,
  - `missing strategy edge fields: none`,
  - `strategy_playbooks table: yes`,
  - `strategy playbook fields: 3`,
  - `missing strategy playbook fields: none`,
  - `baseline/experimental count fields: yes`,
  - `ranking fields: yes`,
  - `edge payload fields: yes`,
  - `playbook/abort fields: yes`,
  - `strategy run membership migration: yes`.
- The same local verifier run also confirmed:
  - market snapshots: 1134,
  - exchange pairs: 3530,
  - item history rows: 7595,
  - daily market stats: 7595,
  - raw samples: 29,
  - source health rows: 3,
  - asset rows: 1134,
  - poe.ninja secondary comparison groups: 42.

## Operational Boundaries

- Did not read or print `.env.local`.
- Did not start Docker or Docker Compose.
- Did not write Postgres rows.
- Did not apply database migrations.
- Did not trigger a Vercel production deployment because there was no new evidence that the previously recorded fair-use deployment blocker was resolved.

## Strategy Test Result

No strategy generation, route math, playbook logic, scanner ranking, or backtest simulation changed.

The checkpoint verifies the database contract needed to persist strategy research outputs later.

## UI / Browser Verification

`npm.cmd run build` passed for the Next.js app and generated all app routes. No browser interaction changed.

## Production Deployment Verification

- Implementation commit `b7b304f407f45c72b1c4eafc8d601cb4c258b863` was created locally.
- Git tag `phase-1-strategy-research-contract` points to the implementation commit.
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

Continue Phase 1 by adding stronger connected warehouse evidence, adding quant/backtest persistence contract evidence, improving production environment proof, or retrying production deploy and smoke verification after Vercel fair-use limits are lifted.

## Commit Hash

Implementation commit: `b7b304f407f45c72b1c4eafc8d601cb4c258b863`

## Git Tag

`phase-1-strategy-research-contract`
