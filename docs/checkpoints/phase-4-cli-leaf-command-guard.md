# Phase 4 CLI Leaf Command Guard

Date: 2026-06-25
Phase: Phase 4
Git tag: `phase-4-cli-leaf-command-guard`
Code commit: `49cda17611c2557c1f3524020f5d2b26ffd66f0d`

## Objective

Prevent leaf CLI commands from silently running expensive default jobs when a user supplies an unsupported subcommand.

## Completed Work

- Added a shared leaf-command action guard for non-flag second arguments.
- Applied the guard to `scan`, `backtest`, and the default `report` branch.
- Preserved flag-first commands such as `scan --dry-run`, `backtest --from`, and `report --refresh`.
- Added regression coverage for `scan unknown` and `backtest unknown`.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`

## Database Migrations

- None

## Commands Run

- `npm.cmd test -- tests/unit/cli.test.ts -t "rejects unknown scan and backtest subcommands"`
- `npm.cmd run typecheck`
- `npm.cmd run lint`
- `git diff --check`
- `npm.cmd test -- tests/unit/cli.test.ts`
- `npm.cmd run build`
- `npm.cmd test`
- `npm.cmd --silent run cli -- phase verify --local-only --format json`
- Added-line secret keyword scan for the changed CLI files.
- `git ls-files .env.local .env .vercel node_modules .next data/market-state.json data/latest-strategies.json data/latest-backtest.json`

## Verification Result

- Focused CLI regression passed: 1 file, 1 test, 57 skipped.
- CLI unit suite passed: 1 file, 58 tests.
- Typecheck passed.
- Lint passed.
- Production build passed.
- `git diff --check` passed.
- Full test suite passed: 35 files, 427 tests.
- Local phase verifier reported 24 pass, 2 warnings, and 1 blocked check.
- Added-line secret keyword scan found no new secrets.
- Sensitive file check found no tracked local env, Vercel, build, dependency, or cache artifacts.

## Strategy Test Result

- Not applicable; this change affects CLI dispatch behavior before scanner or backtest jobs start.

## UI/Browser Verification

- Browser verification not run; this is a CLI behavior change covered by unit tests and production build.

## Known Risks

- Local runtime readiness remains warning because Docker CLI is not installed on this machine.
- Local sync audit remains blocked until Docker/local Postgres and `POT_LOCAL_DATABASE_URL` are configured.
- Production deployment remains blocked by missing GitHub secret `VERCEL_TOKEN`; Vercel deployment will not start until that external secret exists.

## Next Checkpoint

- Continue tightening CLI/API correctness while external Vercel and local Postgres prerequisites are configured.
