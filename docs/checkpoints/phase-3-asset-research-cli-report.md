# Phase 3 Asset Research CLI Report

- checkpoint name: phase-3-asset-research-cli-report
- phase: Phase 3 - Market Browser And Historical Charts
- objective: Add CLI parity for single-asset research reports already exposed by the market asset API.
- commit hash: 259f69e4161ace9b1999ad68fcc89b1772f8c24d
- git tag: phase-3-asset-research-cli-report

## Completed Work

- Added `npm run cli -- report asset-research <assetKey>` with `--asset` and `--asset-id` input support.
- Reused existing market browser data, asset research builder, Markdown exporter, CSV exporter, and not-found exporters.
- Added the command to CLI usage and CSV support documentation.
- Added CLI coverage for encoded positional asset keys, raw `--asset` keys, CSV output, and report help text.

## Changed Files

- `src/cli/index.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-3-asset-research-cli-report.md`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/cli.test.ts -t "asset research"
npm.cmd test -- tests/unit/cli.test.ts -t "asset research|unknown report"
npm.cmd test -- tests/unit/cli.test.ts -t "documents source health|asset research|unknown report"
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --format markdown
git diff --check
git diff -U0 -- src/cli/index.ts tests/unit/cli.test.ts | Select-String -Pattern 'postgres://|postgresql://|DATABASE_URL|POT_LOCAL_DATABASE_URL|VERCEL_TOKEN|CRON_SECRET|POE2ARB_REFRESH_SECRET|BEGIN RSA|BEGIN OPENSSH|sk-[A-Za-z0-9]|ghp_[A-Za-z0-9]|xox[baprs]-' -CaseSensitive
```

## Verification Result

- Focused asset research CLI tests: 1 file passed, 2 tests passed.
- Focused asset research plus unknown-report CLI tests: 1 file passed, 3 tests passed.
- Focused help and CLI regression tests: 1 file passed, 4 tests passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 39 files passed, 522 tests passed.
- Production build: passed.
- Local-only Phase 1 verifier: exited 0 with `passed=26`, `warnings=1`, `blocked=1`.
- Diff whitespace check: passed; Git only reported existing CRLF conversion warnings.
- Sensitive-pattern scan over the changed diff found no matches.

## Strategy Test Result

- Not a strategy math change.
- CLI users can now generate the same single-asset research evidence that `/api/market/[assetId]` already returns.

## UI/Browser Verification

- Not required for this CLI-only report parity change.

## Known Risks

- JSON output returns the full `AssetResearch` object, matching the API detail payload shape instead of introducing a CLI-only summary shape.
- Local-only verifier still warns that Docker/Compose is unavailable in this shell.
- Local-only verifier still blocks local warehouse sync because `POT_LOCAL_DATABASE_URL` is not configured.
- Vercel deployment work remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening from the remaining report/API/UI parity gaps; prioritize small increments that do not require external credentials.
