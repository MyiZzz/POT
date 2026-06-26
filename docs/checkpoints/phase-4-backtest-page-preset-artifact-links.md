# Phase 4 Backtest Page Preset Artifact Links

- checkpoint name: phase-4-backtest-page-preset-artifact-links
- phase: Phase 4 - Long-Term Quant Signals
- objective: Preserve active quant preset provenance in `/backtest` persisted run artifact links.
- commit hash: 0664ce23868757c2020aa4c3e479e4978b2d2e71
- git tag: phase-4-backtest-page-preset-artifact-links

## Completed Work

- Extended `/backtest` persisted quant run artifact links to include active `preset` query parameters.
- Kept existing family, label, and category artifact filters so preset-derived and explicit filters remain visible to the API.
- Preserved existing behavior for regular strategy `backtest` artifact links.
- Added server-rendered page coverage for JSON, Markdown, and CSV artifact links carrying `preset=season-demand`.

## Changed Files

- `src/app/backtest/page.tsx`
- `tests/unit/backtestPage.test.ts`
- `docs/checkpoints/phase-4-backtest-page-preset-artifact-links.md`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/backtestPage.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
npm.cmd test
npm.cmd --silent run cli -- phase verify --local-only --format markdown
git diff --check
git diff -U0 -- src/app/backtest/page.tsx tests/unit/backtestPage.test.ts | Select-String -Pattern 'postgres://|postgresql://|DATABASE_URL|POT_LOCAL_DATABASE_URL|VERCEL_TOKEN|CRON_SECRET|POE2ARB_REFRESH_SECRET|BEGIN RSA|BEGIN OPENSSH|sk-[A-Za-z0-9]|ghp_[A-Za-z0-9]|xox[baprs]-' -CaseSensitive
```

## Verification Result

- Focused backtest page tests: 1 file passed, 10 tests passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Production build: passed.
- Full test suite: 39 files passed, 526 tests passed.
- Local-only Phase 1 verifier: exited 0 with `passed=26`, `warnings=1`, `blocked=1`.
- Diff whitespace check: passed; Git only reported CRLF conversion warnings.
- Sensitive-pattern scan over the changed diff found no matches.

## Strategy Test Result

- Not a strategy math change.
- This checkpoint only preserves existing replay filter context when opening persisted quant run artifacts from the page.

## UI/Browser Verification

- Covered through server-rendered `/backtest` page regression tests.
- Manual browser verification was not required for this link-only UI change.

## Known Risks

- Preset artifact links require a configured warehouse to return non-empty persisted run detail rows.
- Artifact links intentionally include both preset provenance and resolved family/label filters.
- Local-only verifier still warns that Docker/Compose is unavailable in this shell.
- Local-only verifier still blocks local warehouse sync because `POT_LOCAL_DATABASE_URL` is not configured.
- Vercel deployment work remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first report/API parity work, or move to the next bounded Phase 4 quant signal/backtest consistency gap.
