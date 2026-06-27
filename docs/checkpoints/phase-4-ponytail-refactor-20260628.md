# Phase 4 Checkpoint: Medium Ponytail Refactor

## Phase

Phase 4 - Medium Ponytail refactor

## Objective

Slim and harden existing POT code without adding product features, strategy families, data sources, pages, Vercel deployment work, cloud Postgres, or public hourly ingestion.

## Completed Work

- Deduplicated report CSV escaping into one shared `csvCell` helper.
- Added characterization coverage for CSV quoting and spreadsheet-formula neutralization.
- Removed a one-call CLI database comparison wrapper and reused the already parsed target list.
- Removed one-call ingestion status count wrappers.
- Made `RemoteDataComparison.rowDeltaDirections` a required field because every real comparison branch already returns it.
- Removed defensive optional/cast reads for row delta directions in CLI CSV and phase verification evidence.
- Reused existing quant helpers on the backtest page instead of keeping local query/label duplicates.
- Reused the shared quant/market `clamp` helper in quant signals.
- Reduced exchange graph adjacency array copying.
- Reused `recipeStrategyId` for generated recipe strategy ids.
- Deleted a Poe2Scout number-normalization alias.
- Deleted the empty Next config.
- Committed the final `goal.md` and `agents.md` refactor working rules after explicit user approval.

## Commits

- `e87b853` Deduplicate report CSV escaping
- `a18acbb` Inline data audit comparison check
- `888daa9` Inline ingestion status counts
- `c0e8513` Require row delta directions
- `af57da7` Reuse shared clamp for quant signals
- `4c05022` Avoid graph adjacency array copies
- `a124874` Reuse quant query helpers on backtest page
- `fe3ca27` Reuse recipe strategy ids
- `3c143b7` Inline Poe2Scout number normalizer
- `f219185` Remove empty Next config

## Changed Files

- `src/lib/reports/csvCell.ts`
- `src/lib/reports/csv.ts`
- `src/lib/reports/quantCsv.ts`
- `tests/unit/csvCell.test.ts`
- `src/app/backtest/page.tsx`
- `src/cli/index.ts`
- `src/lib/ingestion/status.ts`
- `src/lib/db/audit.ts`
- `src/lib/ingestion/phase1Verification.ts`
- `src/lib/market/currencyUnits.ts`
- `src/lib/quant/signals.ts`
- `src/lib/strategies/graph/buildExchangeGraph.ts`
- `src/lib/strategies/recipe3to1.ts`
- `src/lib/sources/poe2scout.ts`
- `tests/unit/dashboard.test.ts`
- `tests/unit/ingestionStatus.test.ts`
- `next.config.ts` deleted
- `goal.md`
- `agents.md`

## Baseline

- `git status --short --branch`: started from `main` with modified `goal.md` and untracked `agents.md`.
- `codegraph status`: index up to date.
- `npm run db:local:ps`: `pot-postgres-local` healthy on `127.0.0.1:55432`.
- `npm run cli -- db status --local`: configured yes, connected yes, missing POT tables none.
- `npm run cli -- data audit --local --format markdown`: command passed; baseline status was `stale_remote` because local cache was newer than the local warehouse.
- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm test`: passed, 40 files and 530 tests.
- `npm run build`: passed.

## Audit Matrix

| Lane | Result | Evidence |
| --- | --- | --- |
| 1. Baseline and large-module map | Completed with no extra code change. | Baseline commands passed; CodeGraph was up to date; large modules were mapped by line count and CodeGraph before edits. |
| 2. CLI command parsing, repeated validation, and report assembly | Simplified. | `a18acbb` removed the one-call data audit comparison wrapper and reused the already parsed target list. Broader format helpers were left local because CLI/API format semantics differ. |
| 3. DB, migrations, audit, sync, status, and ingestion paths | Simplified. | `888daa9` inlined ingestion status count wrappers; `c0e8513` made row delta directions required and removed optional/cast readers. DB write/schema redesign was left untouched. |
| 4. Report generation, CSV/Markdown helpers, and export formatting | Simplified. | `e87b853` deduplicated CSV escaping into `csvCell` with characterization coverage. `benchmarkCsv.ts` was left local because it currently has different formula-neutralization behavior and needs its own characterization before merging. |
| 5. Strategy, graph, benchmark, ranking, and playbook helpers | Simplified. | `4c05022` removed adjacency array copies; `fe3ca27` reused `recipeStrategyId`. Cycle-search and benchmark helper refactors were deferred because traversal/order/math evidence would need broader characterization. |
| 6. Quant, signal, backtest, and persisted run helpers | Simplified. | `af57da7` reused the shared clamp helper. Research-store transaction dedup and quant backtest map precomputation were audited but deferred because they touch higher-risk DB/backtest flow for modest line savings. |
| 7. UI components, App Router pages, and API route duplication | Simplified. | `a124874` reused quant query helpers on the backtest page. API attachment response helpers were deferred because exact headers and filenames are user-visible and would touch many routes at once. |
| 8. Storage, source adapters, market browser, and asset research helpers | Simplified. | `3c143b7` deleted a Poe2Scout numeric alias. Market browser grouping and asset research hot paths were audited but left for a future characterized slice. |
| 9. Tests, fixtures, checkpoint docs, config, and scripts | Simplified and documented. | `f219185` deleted empty `next.config.ts`; this checkpoint now records the full audit matrix. Shared test fixture extraction was rejected as abstraction for little payoff. |
| 10. Final full verification, checkpoint, tag, and push | Completed after final commands. | This checkpoint records final verification, pushed branch commits, and final tag. |

## Slice Verification

```bash
npm test -- tests/unit/csvCell.test.ts
npm test -- tests/unit/quantSignals.test.ts tests/unit/strategies.test.ts tests/unit/backtestReports.test.ts tests/unit/marketBrowser.test.ts tests/unit/ingestionStatus.test.ts tests/unit/syncPull.test.ts
npm test -- tests/unit/cli.test.ts
npm test -- tests/unit/ingestionStatusInputs.test.ts tests/unit/ingestionStatus.test.ts
npm test -- tests/unit/db.test.ts tests/unit/phaseVerification.test.ts tests/unit/cli.test.ts tests/unit/ingestionStatus.test.ts tests/unit/dashboard.test.ts
npm test -- tests/unit/quantSignals.test.ts
npm test -- tests/unit/strategies.test.ts
npm test -- tests/unit/backtestPage.test.ts tests/unit/quantPage.test.ts tests/unit/quantSignals.test.ts
npm test -- tests/unit/sources.test.ts
npm run typecheck
npm run lint
npm run build
```

All slice checks passed before their commits.

## Final Verification

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run cli -- phase verify --local-only --include-unit-tests --format markdown
```

Results:

- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm test`: passed, 40 files and 530 tests.
- `npm run build`: passed.
- `phase verify --local-only --include-unit-tests`: exit 0, ok yes, passed 27, warnings 1, blocked 0.

The single warning was the existing local sync drift: the live/dry-run cache was newer than the local warehouse. I did not run `data refresh --persist-postgres --local` because this refactor checkpoint should not write warehouse rows.

## Out Of Scope

- No strategy math changed.
- No backtest semantics changed.
- No new routes, commands, pages, strategy families, data sources, dependencies, migrations, Vercel work, cloud Postgres setup, or public hourly ingestion were added.

## Setup Docs

- `goal.md` now records the complete Medium Ponytail Refactor objective, slice plan, verification requirements, and done criteria.
- `agents.md` now records the local agent rules for this refactor scope, including OrbStack Postgres, CodeGraph-first exploration, TDD/characterization expectations, and checkpoint/push rules.

## Follow-Up Candidates

- Reuse `operationCsv()` for duplicate DB/data CLI CSV assembly.
- Consider `benchmarkCsv.ts` CSV escaping only after adding characterization for its current behavior.
- Consider API attachment response helper route-by-route with exact header tests.
- Consider market browser grouping hot-path cleanup with market and quant tests.
- Consider quant backtest lookup-map precomputation with focused replay tests.
