# Forbidden Rites optimization — 2026-09-09

## Scope and baseline

Research targets PoE2 0.5.5 Forbidden Rites only. Existing Runes of Aldur records remain intact and must not enter current research. Prioritize measured algorithm improvements, then Ponytail deletion/reuse; preserve strategy mathematics and public contracts except the requested season transition.

- Started from `afe48d8`, branch `codex/sites-showcase`; work continues on `codex/forbidden-rites-optimization`.
- Existing user edit: `next-env.d.ts` development route import; excluded from commits and restored after generated type checks.
- Source: 32,730 lines / 30,694 non-empty; tests: 20,383 lines.
- OrbStack started at user request. Compose `pot-postgres` healthy; local DB connected, 18 required tables, migrations 0001 and 0002 applied.
- `npm ci`, typecheck, lint, all 547 tests (47.96 s Vitest), and build passed. Install reports nine dependency advisories; dependency upgrades have not been applied.
- Read-only local data audit: cache July 16 and warehouse July 5, both Runes of Aldur; known `stale_remote` drift. No warehouse rows changed.
- Official season evidence: https://www.pathofexile.com/forum/view-thread/4000430 confirms Forbidden Rites fresh economy launched September 4, 2026; Runes of Aldur continues separately.

## Slice 1 — Scout endpoint and exact league selection

- `src/lib/sources/poe2scout.ts`: remove obsolete `/api` base-path segment. Live `/poe2/Leagues`, Forbidden Rites category discovery, currency sample, and SnapshotPairs returned HTTP 200. Existing poe.ninja Forbidden Rites currency endpoint also returned 200.
- Delete fallback to another `IsCurrent` league when the requested league is missing: its conversion rates must never be used for a different requested economy.
- Red/green characterization proves missing league stops after the league request, returns down/empty data, and uses the current URL.
- Checks: sources suite 29 passed; typecheck passed; lint passed; diff whitespace check passed. One test mock lint warning was corrected before completion.
- Delta: source 0; tests +15 (20,398 total). No files merged/deleted, dependencies added, or DB writes.
- Next: default season, cache/research isolation, current live refresh; then measure algorithm paths before edits.

## Slice 2 — current-season research isolation

- Default league and UI/CLI documentation now name Forbidden Rites / 0.5.5. Cache reads reject old/mixed market states and old strategy/replay caches. DB replay history and detail lookup require the current league.
- Removed automatic synthetic fallback from refresh, storage, strategy replay, and quant replay. Empty input stays empty. Strategy replay formulas for explicitly supplied states are unchanged; its production entrypoints have no historical exchange-state loader and now correctly report unavailable history. Quant replay uses the available current-season price history.
- Added cache isolation/nonmutation and absent-history checks. Existing fixture math tests now supply their synthetic states explicitly. Two fixed hash characterizations pin their original league, retaining the exact prior expected hashes.
- Found a pre-existing refresh test tied to the real repository cache. Isolated it in a temporary directory. CLI tests formerly fetched live sources; after the API repair these became unbounded/slow. Interrupted the failing run and added a small test-only network preload, keeping actual source verification separate. Subsequent CLI suite: 89 passed, 28 s.
- Final regression: 40 files / 550 tests passed, 29.21 s. Typecheck, lint and production build passed; narrow source/cache/DB/strategy/quant/API checks passed. Tests never require live research data.
- Live dry run: 687 snapshots, 2,914 directed exchange edges, 2,525 historical prices. Actual refresh: 688 snapshots and 2,914 edges, all Forbidden Rites. The slight count difference is between two live requests.
- Preserved all three prior local cache files as ignored `data/*-before-forbidden-rites-20260909.json` before refreshing. No warehouse writes or old-row deletion. Existing warehouse remains Runes of Aldur and current replay history is empty.
- Source quality remains visible: null/non-positive historical prices and malformed exchange pairs were skipped; Scout category discovery supplied no unique categories. No fabricated replacement data.
- Source 32,726 / 30,691 non-empty (slice -4 / -3); tests 20,452 (+54), excluding the eight-line test-only `.mjs` network preload. No dependency additions.
- Next measurement baseline on a frozen 688-snapshot/2,914-edge cache (11 samples, two warmups): scan 17.483 ms; quant report 6.290 ms; quant replay 35.382 ms; five-edge capped cycle search 0.112 ms. The cycle search does not justify complexity on this measured workload. Investigate repeated replay market summarization first.

### Empty-cache report boundary

Tracing the new empty-cache flow exposed a pre-existing unconditional `toISOString()` in `buildDryRunEvidence`. Missing refresh time now produces `unavailable`, preserving valid timestamp behavior. The cache isolation test also runs a dry-run report on the empty state. Focused cache/strategy tests pass; source +1 line, tests +2.

## Slice 3 — reuse quant replay market summaries

- `runQuantSignalBacktest` lazily summarizes each visited historical state once. `buildQuantSignalReport` accepts that already-computed summary; ordinary callers retain the same default calculation. Memoization is local to one replay, with no cross-request stale state.
- Complete frozen-cache output hashes match for strategy scans, signal reports, replay trades/metrics and cycle searches. Replay hash: `f889860b090ba1edfc23e6dd769b357024117a47fdc7a5f59ee9debd859b7412` (only wall-clock generatedAt normalized).
- Alternating in-process A/B, 21 measured samples per variant after warmups: baseline 36.054 ms, current 28.162 ms, about 21.9% lower. An earlier paired run measured 27.889 → 21.757 ms, consistent improvement despite absolute runtime variation.
- Reproduce with `node --import tsx tests/benchmarks/quantReplay.ts frozen-market.json baseline-module.mts`; extract the baseline module from `3aa91af:src/lib/quant/backtest.ts`. Without a baseline path the script reports current timing/hash. Use identical frozen inputs.
- Added a filtered-result and input-nonmutation check for supplied summaries. Quant tests 44 passed; related quant/dashboard/backtest-page tests passed; typecheck and lint passed.
- Delta: source +4 lines. One 36-line benchmark script replaces ad hoc performance claims with a reusable exact-output check. No formulas, ordering, selection bounds or time-window rules changed.

## Slice 4 — merge duplicate snapshot-history calculations

- Replaced `snapshotPriorPrice` and `snapshotHistoryHours` with one `snapshotPriceObservation`; their only caller now receives both values from one filter/sort pass. Same prior-price search, invalid-time fallback, price validity and stable-tie ordering.
- Source -16 lines. Quant/DB tests: 99 passed. Typecheck and lint passed. Complete frozen scan/signal/replay/cycle hashes match; paired reference comparison also matched eight empty/invalid/tied timestamp variants.
- Signal timing was noisy: one alternating run measured 5.054 → 4.382 ms; another under concurrent phase verification measured 7.338 → 7.435 ms. No stable whole-report speedup is claimed for this slice. It removes a demonstrably duplicated filter/sort and reduces code.
