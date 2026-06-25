# Phase 1 CLI Target Conflict Gate

- checkpoint name: phase-1-cli-target-conflict-gate
- phase: Phase 1 - Postgres Data Foundation
- objective: Reject contradictory CLI database target selectors before status, refresh, or persistence work starts.
- commit hash: 1e09c73c194ae8d2d276c78119b1bdbcda29afd3
- git tag: phase-1-cli-target-conflict-gate

## Completed Work

- Added early CLI validation for contradictory database target selectors.
- Rejected `--db-target remote` combined with `--local`.
- Rejected `--db-target local` combined with `--remote` or `--db`.
- Preserved intentional multi-target audit workflows such as `data audit --remote --local`.
- Added regression coverage that conflicts exit 1 through stdout with empty stderr and no status payload.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/cli.test.ts -t "database target"
npm.cmd test -- tests/unit/cli.test.ts -t "remote and local warehouse audit|database recovery commands for both targets|data audit CSV with local cache"
npm.cmd test -- tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
```

## Verification Result

- Focused database-target tests: 2 passed.
- Multi-target audit regression tests: 3 passed.
- Full CLI test file: 66 passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 489 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan on changed diff: no matches.

## Strategy Test Result

- Not strategy-specific.

## UI/Browser Verification

- Not applicable.

## Known Risks

- Scripts relying on `--db-target` silently overriding an opposite shortcut flag now fail and must choose one target.
- Vercel deployment configuration remains intentionally deferred until the local goal work is complete.

## Next Checkpoint

- Preserve market browser navigation context between filtered asset lists and asset detail pages.
