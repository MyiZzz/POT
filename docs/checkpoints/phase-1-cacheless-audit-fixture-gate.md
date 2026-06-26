# Phase 1 Cacheless Audit Fixture Gate

- checkpoint name: phase-1-cacheless-audit-fixture-gate
- phase: Phase 1 - Reliable Data Foundation
- objective: Prevent local warehouse audit commands from reporting fixture data as if a real local market cache exists.
- commit hash: e8e9e57984debc78b81127627f8f18e45f75f146
- git tag: phase-1-cacheless-audit-fixture-gate

## Completed Work

- Added a local-cache-only market-state loader for CLI audit/status commands.
- Changed `data audit` to fail with an explicit refresh instruction when no local cache exists.
- Changed `sync status` to fail with the same explicit refresh instruction when no local cache exists.
- Added an empty-workspace CLI regression test so a cache-less cwd cannot silently fall back to fixture data.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/cli.test.ts -t "does not audit fixture data when local cache is missing"
npm.cmd test -- tests/unit/cli.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- src/cli/index.ts tests/unit/cli.test.ts | Select-String -Pattern "SECRET|TOKEN|DATABASE_URL=|postgres://|password|Bearer" -CaseSensitive
```

## Verification Result

- Focused cache-less CLI regression test: 1 passed, 77 skipped.
- CLI test file: 78 passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 509 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan: no real secrets; only blanked test environment variable names matched.

## CLI Verification

- `data audit --format json` from an empty local cwd exits with status `1`.
- `sync status --format json` from an empty local cwd exits with status `1`.
- Both commands print `No market state exists. Run data refresh first.`
- Failure output does not contain `fixture:`, `latestSnapshotHash`, or `marketSnapshots`.

## Known Risks

- `phase verify` can still load fixture data on the no-refresh path; that path has broader report semantics and should be handled in a separate focused checkpoint.
- Local warehouse verification remains blocked until Docker/Compose and `POT_LOCAL_DATABASE_URL` are configured.
- Vercel deployment configuration remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; run a fresh read-only scan before choosing the next small fix.
