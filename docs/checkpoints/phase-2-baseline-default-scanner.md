# Phase 2 Baseline Default Scanner Checkpoint

- date: 2026-06-23
- code commit: ca1403bf6c7ed2ca7a012b6947a926321693c03b
- objective: keep experimental strategy families out of the default main scanner ranking until a user explicitly selects a research family filter.

## Changes

- `defaultScannerStrategyFilters.family` now defaults to `baseline`.
- `/scanner` computes best ROI and default selected strategy from the filtered visible scanner list.
- `/scanner` includes `family` in the client table remount key so shareable family URLs refresh table state.
- CLI usage documents `--family baseline|experimental|all`.
- README and algorithm docs state that default scanner output is baseline-only, while `family=experimental`, `family=all`, `--family experimental`, and `--family all` remain available for research review.
- Unit coverage now verifies default baseline filtering, explicit all-family parsing, API default family behavior, and scanner page experimental detail rendering when the experimental family is selected.

## Verification

- `npm.cmd test -- tests/unit/strategyFilters.test.ts tests/unit/strategies.test.ts tests/unit/cli.test.ts`: 3 files passed, 89 tests passed.
- `npm.cmd run typecheck`: passed.
- default CLI behavior check: `scan --dry-run --top 10 --min-roi 0.03 --min-liquidity 10 --format json` returned `family=baseline`, `count=10`, `nonBaseline=0`.
- explicit all-family CLI behavior check: `scan --dry-run --top 10 --family all --min-roi 0.03 --min-liquidity 10 --format json` returned `family=all`.
- `npm.cmd run lint`: passed.
- `git diff --check`: passed.
- diff secret scan for connection strings, Vercel/GitHub/OpenAI-style tokens, and private key headers: no matches.
- `git ls-files .env.local .env .vercel node_modules .next`: no tracked files.
- `npm.cmd test`: 33 files passed, 403 tests passed.
- `npm.cmd run build`: passed with Next.js production build.

## Known External Blockers

- GitHub secret `VERCEL_TOKEN` is still missing for the Deploy to Vercel workflow.
- The connected Vercel project/account still reports deployment-disabled behavior in scheduler evidence (`DEPLOYMENT_DISABLED` / HTTP 402).
- Production refresh readiness still depends on configured runtime secrets/env such as `DATABASE_URL` and a cron refresh secret.

These blockers are outside this code checkpoint and must be fixed in GitHub/Vercel configuration before production deployment and scheduler checks can turn green.
