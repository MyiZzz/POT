# Phase 1 Phase Verify Cacheless Fixture Gate

- checkpoint name: phase-1-phase-verify-cacheless-fixture-gate
- phase: Phase 1 - Reliable Data Foundation
- objective: Prevent `phase verify` from building Phase 1 evidence from fixture data when no local market cache exists.
- commit hash: d3922a4962b726ebc942d212dd249a020222c36a
- git tag: phase-1-phase-verify-cacheless-fixture-gate

## Completed Work

- Moved no-refresh `phase verify` cache validation ahead of unit-test evidence, source validation, and refresh dry-run work.
- Reused the local-cache-only market-state loader added for `data audit` and `sync status`.
- Changed cache-less `phase verify --local-only` to fail fast with the same refresh instruction as the audit/status commands.
- Updated the empty-workspace CLI regression test to cover `data audit`, `sync status`, and `phase verify`.
- Made the empty-workspace test runner use the system temp directory with an explicit `tsx --tsconfig` path.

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
- Sensitive-pattern scan: no matches.

## CLI Verification

- `phase verify --local-only --format json` from an empty cwd now exits with status `1`.
- The command prints `No market state exists. Run data refresh first.`
- Failure output does not contain `fixture:`, `marketSnapshots`, `latestSnapshotHash`, or `# Phase 1 Verification`.
- Existing `phase verify --refresh-cache` behavior is unchanged; it can still refresh and save a cache before building evidence.

## Known Risks

- Cache-less no-refresh automations must run `data refresh` first or use `phase verify --refresh-cache`.
- Local warehouse verification remains blocked until Docker/Compose and `POT_LOCAL_DATABASE_URL` are configured.
- Vercel deployment configuration remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; run a fresh read-only scan before choosing the next small fix.
