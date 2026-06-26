# Phase 2 CLI Graph Cap Bounds

- checkpoint name: phase-2-cli-graph-cap-bounds
- phase: Phase 2 - Short-Term Arbitrage Engine
- objective: Keep CLI route graph search caps bounded consistently with API scanner caps.
- commit hash: e9f1b4d10573768d486540a91eee817e96a07c76
- git tag: phase-2-cli-graph-cap-bounds

## Completed Work

- Added CLI upper bounds for `--graph-max-edges` and `--graph-max-outgoing`.
- Matched API bounds: max 500 graph edges and max 50 outgoing edges per source asset.
- Kept invalid or over-limit graph caps as fail-fast CLI errors before report generation or persistence.
- Added CLI regression coverage for over-limit standalone graph-audit and strategy scan paths.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/cli.test.ts -t "rejects invalid standalone route graph caps"
npm.cmd test -- tests/unit/cli.test.ts -t "rejects invalid strategy scan graph caps"
npm.cmd test -- tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- src/cli/index.ts tests/unit/cli.test.ts | Select-String -Pattern "SECRET|TOKEN|DATABASE_URL=|postgres://|password|Bearer" -CaseSensitive
```

## Verification Result

- Focused standalone graph cap test: 1 passed, 77 skipped.
- Focused strategy scan graph cap test: 1 passed, 77 skipped.
- CLI test file: 78 passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 510 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan: only literal test assertions for `postgres://` and `password`; no credentials.

## CLI Verification

- `report graph-audit --graph-max-edges 501` now exits before report generation.
- `scan --graph-max-outgoing 51 --persist-postgres` now exits before strategy generation or persistence.
- Failure output contains no graph audit, strategies, persistence result, database URL, or password content.

## Known Risks

- CLI users who previously passed graph caps above API bounds must lower them or change the shared cap policy explicitly.
- Vercel deployment configuration remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; next candidates include scanner page/API filter parity or quant persistence filter provenance.
