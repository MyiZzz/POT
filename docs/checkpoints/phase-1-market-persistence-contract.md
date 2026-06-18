# Checkpoint: phase-1-market-persistence-contract

## Phase

Phase 1: Postgres data foundation and full market ingestion verification.

## Objective

Make Phase 1 verification explicitly prove the `market_snapshots_hourly` and `exchange_pairs_hourly` warehouse contracts from `goal.md`: hourly market snapshots must preserve source, league, realm, asset, captured hour, Exalted/Divine/Chaos prices, liquidity proxies, confidence, raw JSON, and idempotency keys; exchange pairs must preserve source, route assets, rates, reverse rates, liquidity, gold cost, confidence, raw JSON, and idempotency keys.

## Completed Work

- Added a `market_persistence_contract` check to Phase 1 verification reports.
- The check inspects migration dry-run SQL for required `market_snapshots_hourly` and `exchange_pairs_hourly` tables, fields, pricing/liquidity evidence, exchange rate/gold-cost fields, confidence/raw JSON fields, and hourly idempotency keys.
- Wired the check into both local and full Phase 1 verifier scopes.
- Added regression coverage for:
  - valid migration SQL passing the market persistence contract,
  - broken migration SQL blocking and listing missing market snapshot and exchange-pair fields.

## Changed Files

- `docs/checkpoints/phase-1-market-persistence-contract.md`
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
  - passed checks: `20`,
  - warnings: `1`,
  - blocked checks: `1`.
- Market persistence contract reported:
  - `market_snapshots_hourly table: yes`,
  - `market snapshot fields: 17`,
  - `missing snapshot fields: none`,
  - `exchange_pairs_hourly table: yes`,
  - `exchange pair fields: 18`,
  - `missing pair fields: none`,
  - `snapshot pricing fields: yes`,
  - `snapshot liquidity fields: yes`,
  - `exchange rate/cost fields: yes`,
  - `confidence/raw json fields: yes`,
  - `hourly idempotency keys: yes`.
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

## UI / Browser Verification

`npm.cmd run build` passed for the Next.js app and generated all app routes. No browser interaction changed.

## Production Deployment Verification

- Implementation commit `b2ab9e236fbd17b2bbb69d3d7ddefcb215f713d8` was created locally.
- Git tag `phase-1-market-persistence-contract` points to the implementation commit.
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

Implementation commit: `b2ab9e236fbd17b2bbb69d3d7ddefcb215f713d8`

## Git Tag

`phase-1-market-persistence-contract`
