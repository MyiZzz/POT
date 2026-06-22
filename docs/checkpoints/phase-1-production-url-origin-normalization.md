# Checkpoint: phase-1-production-url-origin-normalization

## Phase

Phase 1: Postgres Data Foundation

## Objective

Keep production smoke and deployment environment verification pointed at the deployed site origin even when the only configured production hint is a protected refresh endpoint such as `REFRESH_URL`.

## Completed Work

- Normalized absolute production URL inputs to their site origin.
- Stripped accidental paths, query strings, and fragments from bare host URL inputs before smoke or deployment checks append API paths.
- Prevented `REFRESH_URL` query parameters from being carried into production verification reports.
- Added unit coverage for cron endpoint `REFRESH_URL` values and bare host values with accidental paths.

## Changed Files

- `src/lib/ingestion/productionUrl.ts`
- `tests/unit/productionUrl.test.ts`
- `docs/checkpoints/phase-1-production-url-origin-normalization.md`

## Database Migrations

None.

## Commands Run

```bash
npm.cmd test -- --run tests/unit/productionUrl.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd exec --package vercel@54.9.1 -- vercel deploy --prod --yes
```

## Verification Result

- Focused production URL unit tests passed: 1 file, 6 tests.
- Typecheck passed with `next typegen && tsc --noEmit`.
- Lint passed with `eslint . --max-warnings=0`.
- Full unit suite passed: 33 files, 397 tests.
- Production build passed and generated all current app and API routes.
- Direct Vercel CLI deploy did not reach the project build step because the local machine failed to establish the TLS connection to `https://vercel.com/.well-known/openid-configuration`.

## Strategy Test Result

Not applicable. This checkpoint only changes production URL selection for deployment and Phase 1 verification commands.

## UI/Browser Verification

Not applicable. No UI surface changed.

## Known Risks

- This does not configure `DATABASE_URL`, `POT_LOCAL_DATABASE_URL`, cron secrets, or GitHub Vercel deployment secrets.
- This does not restore the Vercel project live state.
- Direct Vercel CLI deploy verification is still subject to local network availability.

## Next Checkpoint

Continue reducing Phase 1 verification blind spots that do not require unavailable credentials, then rerun full base verification before pushing.

## Commit Hash

Code checkpoint commit: `eafc5b7929ff5c66f687eb145c4d3caffb996531`

## Git Tag

`phase-1-production-url-origin-normalization`
