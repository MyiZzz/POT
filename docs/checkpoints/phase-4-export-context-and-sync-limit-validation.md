# Phase 4 Export Context And Sync Limit Validation

- checkpoint name: phase-4-export-context-and-sync-limit-validation
- phase: Phase 4 - Long-Term Quant Signal Engine
- objective: Keep quant backtest exports traceable and reject unsafe sync pull sample limits before database work.
- commit hash: c27422d9327a1cdc1abd3b91841184babe805398
- git tag: phase-4-export-context-and-sync-limit-validation

## Completed Work

- Added optional quant backtest export context for CSV and Markdown outputs.
- Passed API quant backtest filters into JSON, CSV, and Markdown from one shared context object.
- Passed CLI quant backtest filters into CSV and Markdown exports.
- Preserved direct helper calls without context so existing report-only exports keep their previous shape.
- Replaced the permissive `sync pull --raw-sample-limit` parser with strict positive-integer validation.
- Added a `1000` upper bound for `sync pull --raw-sample-limit` to avoid accidental huge Postgres `LIMIT` values.

## Changed Files

- `src/app/api/quant/backtest/route.ts`
- `src/cli/index.ts`
- `src/lib/reports/markdown.ts`
- `src/lib/reports/quantCsv.ts`
- `tests/unit/cli.test.ts`
- `tests/unit/quantSignals.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/quantSignals.test.ts
npm.cmd test -- tests/unit/cli.test.ts -t "rejects invalid sync pull raw sample limits before database access"
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
git diff -- src/app/api/quant/backtest/route.ts src/cli/index.ts src/lib/reports/markdown.ts src/lib/reports/quantCsv.ts tests/unit/cli.test.ts tests/unit/quantSignals.test.ts | Select-String -Pattern 'postgres(ql)?://[^\s"'']+|sk-[A-Za-z0-9]|VERCEL_TOKEN=|DATABASE_URL=|POT_LOCAL_DATABASE_URL='
npm.cmd --silent run cli -- quant backtest --family trend_momentum --label watch --category runes --top 8 --horizon-hours 2 --max-windows 6 --format markdown
npm.cmd --silent run cli -- quant backtest --family trend_momentum --label watch --category runes --top 8 --horizon-hours 2 --max-windows 6 --format csv
```

## Verification Result

- Focused quant signal tests: 40 passed.
- Focused CLI raw-sample-limit test: 1 passed, 73 skipped.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 504 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan: no matches.
- Direct CLI quant backtest Markdown smoke: filter context present.
- Direct CLI quant backtest CSV smoke: filter columns and values present.

## Export Context Verification

- API and CLI CSV exports now include `filter_category`, `filter_family`, `filter_label`, `filter_preset`, `filter_top`, `filter_horizon_hours`, and `filter_max_windows` when context is supplied.
- API and CLI Markdown exports now include filter lines for category, family, label, preset, top, horizon hours, and max windows when context is supplied.
- Quant backtest JSON keeps the same filter context source as CSV and Markdown.

## Sync Limit Verification

- `sync pull --raw-sample-limit nope` exits before database work with `Invalid --raw-sample-limit: nope. Use a positive integer.`
- `sync pull --raw-sample-limit 999999999` exits before database work with `Invalid --raw-sample-limit: 999999999. Use a positive integer up to 1000.`
- The regression test asserts the invalid-limit output does not contain database connection errors.

## Known Risks

- Consumers that assume the previous quant backtest CSV header exactly may need to account for optional filter columns on context-aware exports.
- Local warehouse verification remains blocked until Docker/Compose and `POT_LOCAL_DATABASE_URL` are configured.
- Vercel deployment configuration remains intentionally deferred until local goal work is complete.

## Next Checkpoint

- Continue local-first hardening and leave Vercel deployment work for the later deployment phase.
