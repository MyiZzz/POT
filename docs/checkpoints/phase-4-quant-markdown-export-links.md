# Phase 4 Quant Markdown Export Links

- checkpoint name: phase-4-quant-markdown-export-links
- phase: Phase 4 - Long-Term Quant Signals
- objective: Expose Quant page Markdown exports and preserve quant preset provenance in signal exports.
- commit hash: ec376bb81041dd5ef49b9615b7ad9293ea8d6097
- git tag: phase-4-quant-markdown-export-links

## Completed Work

- Added Quant page `Signals Markdown` and `Backtest Markdown` report links.
- Preserved selected quant presets in Quant page report URLs.
- Included selected presets in quant signal CSV and Markdown export context.
- Added API and page regression coverage for Markdown links and preset provenance.
- Updated affected CLI CSV expectations for the appended `filter_preset` export column.

## Changed Files

- `src/app/quant/page.tsx`
- `src/app/api/quant/route.ts`
- `src/lib/reports/quantCsv.ts`
- `src/lib/reports/markdown.ts`
- `tests/unit/quantPage.test.ts`
- `tests/unit/quantSignals.test.ts`
- `tests/unit/cli.test.ts`
- `docs/checkpoints/phase-4-quant-markdown-export-links.md`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/quantPage.test.ts tests/unit/quantSignals.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd test -- tests/unit/cli.test.ts -t "quant scan CSV|quant backtest|documents source health"
npm.cmd test -- tests/unit/quantPage.test.ts tests/unit/quantSignals.test.ts
npm.cmd test
npm.cmd run build
npm.cmd --silent run cli -- phase verify --local-only --format markdown
git diff --check
git diff -U0 -- src/app/quant/page.tsx src/app/api/quant/route.ts src/lib/reports/quantCsv.ts src/lib/reports/markdown.ts tests/unit/quantPage.test.ts tests/unit/quantSignals.test.ts tests/unit/cli.test.ts | Select-String -Pattern 'postgres://|postgresql://|DATABASE_URL|POT_LOCAL_DATABASE_URL|VERCEL_TOKEN|CRON_SECRET|POE2ARB_REFRESH_SECRET|BEGIN RSA|BEGIN OPENSSH|sk-[A-Za-z0-9]|ghp_[A-Za-z0-9]|xox[baprs]-' -CaseSensitive
```

## Verification Result

- Focused Quant page and signal report tests: 2 files passed, 42 tests passed.
- Focused affected CLI tests: 1 file passed, 7 tests passed.
- Typecheck: passed.
- Lint: passed.
- Full test suite: 39 files passed, 523 tests passed.
- Production build: passed.
- Local-only Phase 1 verifier: exited 0 with `passed=26`, `warnings=1`, `blocked=1`.
- Diff whitespace check: passed; Git only reported CRLF conversion warnings.
- Sensitive-pattern scan over the changed diff found no matches.

## Strategy Test Result

- Not a short-term strategy math change.
- Quant report exports now preserve preset provenance consistently across page links, API CSV, and API Markdown.

## UI/Browser Verification

- Covered through server-rendered Quant page regression tests.
- Manual browser verification was not required for this report-link-only UI change.

## Known Risks

- CSV consumers that parse quant signal filter columns by position must accept the appended `filter_preset` column before `filter_top`.
- Local-only verifier still warns that Docker/Compose is unavailable in this shell.
- Local-only verifier still blocks local warehouse sync because `POT_LOCAL_DATABASE_URL` is not configured.
- Vercel deployment work remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first Phase 4 parity work; likely next candidate is `quant scan --preset` CLI support.
