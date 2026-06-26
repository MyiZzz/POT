# Phase 4 CSV Formula Neutralization

- checkpoint name: phase-4-csv-formula-neutralization
- phase: Phase 4 - Long-Term Quant Signal Engine
- objective: Keep externally sourced text literal when market CSV exports are opened in spreadsheet tools.
- commit hash: 726e933839a06a89d7b3c82669e1a0d62ca62973
- git tag: phase-4-csv-formula-neutralization

## Completed Work

- Hardened the shared CSV cell serializer for string values beginning with formula-leading characters.
- Neutralized text cells that start with `=`, `+`, `-`, `@`, tab, or carriage return by prefixing an apostrophe.
- Preserved numeric values as numeric cells, including negative numbers.
- Added market CSV regression coverage for dangerous asset text fields.

## Changed Files

- `src/lib/reports/csv.ts`
- `tests/unit/marketBrowser.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd exec vitest run tests/unit/marketBrowser.test.ts tests/unit/marketApi.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- src/lib/reports/csv.ts tests/unit/marketBrowser.test.ts | Select-String -Pattern 'postgres(ql)?://[^\s"'']+|sk-[A-Za-z0-9]|VERCEL_TOKEN=|DATABASE_URL=|POT_LOCAL_DATABASE_URL='
```

## Verification Result

- Focused market tests: 30 passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 499 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan: no matches.

## CSV Verification

- Dangerous market text values such as `=2+3` and `+currency` now export as `'=2+3` and `'+currency`.
- Numeric negative cells still export as `-1`, not `'-1`.
- CSV values containing carriage returns are now quoted by the shared serializer.

## Known Risks

- Strict downstream CSV snapshots may see apostrophe-prefixed values for newly neutralized dangerous strings.
- Vercel deployment configuration remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; run another small read-only scan before selecting the next fix.
