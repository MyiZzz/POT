# Phase 4 Quant CSV Formula Neutralization

- checkpoint name: phase-4-quant-csv-formula-neutralization
- phase: Phase 4 - Long-Term Quant Signal Engine
- objective: Keep externally sourced quant CSV text literal when exports are opened in spreadsheet tools.
- commit hash: db51b0ecb0e8291fade4db232491d7aa247aa486
- git tag: phase-4-quant-csv-formula-neutralization

## Completed Work

- Hardened the quant CSV serializer for string values beginning with formula-leading characters.
- Neutralized text cells that start with `=`, `+`, `-`, `@`, tab, or carriage return by prefixing an apostrophe.
- Preserved numeric values as numeric cells, including negative numbers.
- Added quant signal CSV regression coverage for dangerous asset text and reason fields.

## Changed Files

- `src/lib/reports/quantCsv.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/quantSignals.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- src/lib/reports/quantCsv.ts tests/unit/quantSignals.test.ts | Select-String -Pattern 'postgres(ql)?://[^\s"'']+|sk-[A-Za-z0-9]|VERCEL_TOKEN=|DATABASE_URL=|POT_LOCAL_DATABASE_URL='
```

## Verification Result

- Focused quant signal tests: 40 passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 503 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan: no matches.

## CSV Verification

- Dangerous quant text values such as `=2+3`, `+currency`, and `=reason` now export as `'=2+3`, `'+currency`, and `'=reason`.
- Numeric negative cells still export as `-1`, not `'-1`.
- CSV values containing carriage returns are now quoted by the quant serializer.

## Known Risks

- Strict downstream quant CSV snapshots may see apostrophe-prefixed values for newly neutralized dangerous strings.
- Vercel deployment configuration remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening; fold in the active read-only scan results before selecting the next fix.
