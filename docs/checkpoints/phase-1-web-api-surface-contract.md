# Checkpoint: phase-1-web-api-surface-contract

## Phase

Phase 1: Postgres data foundation and full market ingestion verification.

## Objective

Make Phase 1 verification explicitly prove the Web API surface required by `goal.md`: source health, ingestion status, latest strategies, strategy detail, market assets, asset history, quant signals, backtest summaries, and protected refresh routes must stay available before relying on Vercel as the continuous delivery target.

## Completed Work

- Added a `web_api_surface_contract` check to Phase 1 verification reports.
- The check scans `src/app/api/**/route.ts` files for required route presence, exported HTTP methods, JSON/Markdown/CSV output support where required, and refresh endpoint protection.
- Wired the check into both local and full Phase 1 verifier scopes.
- Added regression coverage for:
  - the current Web API surface passing the contract,
  - a missing quant route blocking verification,
  - a missing CSV export blocking verification,
  - a refresh route without protection blocking verification.

## Changed Files

- `docs/checkpoints/phase-1-web-api-surface-contract.md`
- `src/lib/ingestion/phase1Verification.ts`
- `tests/unit/phaseVerification.test.ts`

## Database Migrations

None.

This checkpoint only strengthens read-only verifier evidence. It does not write Postgres rows, alter schemas, or apply migrations.

## Commands Run

```bash
npm.cmd test -- tests/unit/phaseVerification.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd --silent test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --format json
```

## Verification Result

- Focused Phase 1 verification test passed: 1 file, 26 tests.
- Typecheck passed.
- Lint passed.
- Full unit suite passed: 31 files, 336 tests.
- Production build passed.
- Local Phase 1 verification completed read-only with:
  - overall report `ok: false`,
  - passed checks: `23`,
  - warnings: `2`,
  - blocked checks: `1`.
- Web API surface contract reported `pass` and confirmed:
  - `/api/sources`: GET, JSON/Markdown/CSV,
  - `/api/ingestion`: GET, JSON/Markdown/CSV,
  - `/api/strategies`: GET, JSON/Markdown/CSV,
  - `/api/strategies/[id]`: GET, JSON/Markdown,
  - `/api/market`: GET, JSON/Markdown/CSV,
  - `/api/market/[assetId]`: GET, JSON/Markdown,
  - `/api/market/[assetId]/history`: GET, JSON/Markdown/CSV,
  - `/api/quant`: GET, JSON/Markdown/CSV,
  - `/api/quant/backtest`: GET, JSON/Markdown/CSV,
  - `/api/backtest`: GET, JSON/Markdown,
  - `/api/backtest/history`: GET, JSON/Markdown/CSV,
  - `/api/cron/refresh`: GET, JSON, protected,
  - `/api/refresh`: POST, JSON, protected.

## Operational Boundaries

- Did not read or print `.env.local`.
- Did not start Docker or Docker Compose.
- Did not write Postgres rows.
- Did not apply database migrations.
- Did not trigger a Vercel production deployment because there was no new evidence that the previously recorded fair-use deployment blocker was resolved.

## Strategy Test Result

No strategy generation, route math, playbook logic, scanner ranking, or backtest simulation changed.

The checkpoint verifies that the API routes exposing those results remain present and export the expected formats.

## UI / Browser Verification

`npm.cmd run build` passed for the Next.js app and generated all app routes. No browser interaction changed.

## Production Deployment Verification

- Git push to `origin/main` remains the current update path for the connected Vercel project while direct production deployment is blocked.
- After the fair-use block is resolved, rerun:

```bash
npm.cmd exec --package vercel@54.9.1 -- vercel --prod --yes
npm.cmd run cli -- deploy smoke --url https://pot-puce-seven.vercel.app --concurrency 1 --retry-count 1 --retry-delay-ms 250
```

## Known Risks

- This checkpoint proves static API route surface coverage, not live production endpoint responses.
- Local Phase 1 verification remains blocked until the local warehouse connection is configured and audited.
- Local runtime readiness remains a warning while Docker CLI and Docker Compose are unavailable.
- Production remains on the previously successful Vercel deployment until the fair-use block is resolved and a new production deploy is verified.

## Next Checkpoint

Continue Phase 1 by adding stronger connected warehouse evidence, improving production environment proof, or retrying production deploy and smoke verification after Vercel fair-use limits are lifted.

## Commit Hash

Implementation commit: `776886248b3534da4bc9928ca87108d843c36bca`

## Git Tag

`phase-1-web-api-surface-contract`
