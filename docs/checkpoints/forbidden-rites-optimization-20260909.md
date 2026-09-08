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
- Delta: source +1 line. One 35-line benchmark script replaces ad hoc performance claims with a reusable exact-output check. No formulas, ordering, selection bounds or time-window rules changed.

## Slice 4 — merge duplicate snapshot-history calculations

- Replaced `snapshotPriorPrice` and `snapshotHistoryHours` with one `snapshotPriceObservation`; their only caller now receives both values from one filter/sort pass. Same prior-price search, invalid-time fallback, price validity and stable-tie ordering.
- Source -16 lines. Quant/DB tests: 99 passed. Typecheck and lint passed. Complete frozen scan/signal/replay/cycle hashes match; paired reference comparison also matched eight empty/invalid/tied timestamp variants.
- Signal timing was noisy: one alternating run measured 5.054 → 4.382 ms; another under concurrent phase verification measured 7.338 → 7.435 ms. No stable whole-report speedup is claimed for this slice. It removes a demonstrably duplicated filter/sort and reduces code.

## Lane review and remaining candidates

The July 16 checkpoint already records 33 verified refactor slices across these lanes. This run revisited the current data flow and measured the newly usable live workload; unchanged previously audited contracts were not rewritten for line-count targets.

| Lane | Current review/result | Remaining boundary |
| --- | --- | --- |
| CLI and command assembly | Removed live fixture substitution, current-league help; 89 CLI contract tests pass with isolated storage/network. | Existing parameter/report functions encode tested command contracts; generic dispatch rewrites offer no measured benefit. |
| Phase/audit builders | Local phase verifier exercised source, migration, cache, sync and export contracts; 26 pass, one warning, one external-data block. | Do not lower category requirements to conceal missing unique-item data. |
| API responses | Current-season reads flow through shared storage; protected refresh no longer injects fixtures; JSON/CSV/Markdown suites pass. | Public route removal and CSV schema changes remain outside scope. |
| DB/sync/ingestion | Exact source league, fixed Scout path, replay SQL league filter, healthy unchanged schema; read-only DB checks pass. | Bulk-upsert rewrites require duplicate-key/count/rollback characterization and DB mutation approval; no smaller equivalent SQL cut identified. |
| Reports/exports | Missing strategy history is explicit in Markdown and UI; current signal/replay hashes and CSV contracts preserved. | Remaining explicit wide CSV schemas carry column ordering and escaping contracts; unifying different escaping policies would change bytes. |
| UI/pages | Current league/version, empty-state handling; six pages exercised with live and missing cache. | Scanner/dashboard aliases remain public routes; tiny query/link wrappers do not justify changing navigation contracts. |
| Strategy/graph/ranking | Traced scanner, graph construction, cycle search, execution sizing and ranking; frozen scan/cycle outputs identical. | Capped five-edge cycle search measured 0.112 ms. Replacing sort with top-k selection could change the ROI-tolerance/tie comparator's ordering; no cap or formula changes. |
| Quant/backtest/persistence | Removed automatic synthetic replay; reuse per-window market summaries; merge repeated history sorting. Exact-output checks and all quant tests pass. | Standard strategy replay lacks real historical exchange-state loading; reconstructing past edges from current rates would fabricate data. |
| Sources/storage/market research | Verified current endpoints and new-league sample rows; reject old/mixed caches and retain originals. Existing market grouping/backfill already uses shared primitives. | Source returned no unique categories; no new data source added. Daily price labels cannot establish precise intraday availability. |
| Tests/config/docs | Fixed real-cache and live-network dependence in tests, added reproducible benchmark; documented checks and limits. | Dependency install reports nine pre-existing advisories; no unrelated dependency upgrade or deployment performed. |

## Final verification and state

- Source: 32,730 → 32,712 lines (-18); non-empty 30,694 → 30,678 (-16).
- Tracked TypeScript tests/benchmark: 20,383 → 20,499 lines (+116); separate test-only network preload is eight lines.
- Final typecheck and zero-warning lint passed. Full test suite: 40 files / 551 tests passed (45.10 s Vitest / 45.53 s wall); production build passed (13.40 s wall). These timings overlapped phase verification and are not performance comparisons.
- `phase verify --local-only --include-unit-tests --format markdown`: exited 0, **26 pass / 1 warning / 1 blocked**, `ok: no`; bounded suite 23 files / 428 tests passed. Block: seven missing categories (`accessory`, `armour`, `flask`, `jewel`, `map`, `sanctum`, `weapon`), corresponding to unique items absent from the upstream feed. Warning: preserved old warehouse vs new cache drift.
- `db status --local`, `data audit --local` baseline, and final `sync status --local` completed read-only. Local warehouse remains intact. Actual `/api/backtest/history?target=local` returns zero current-league runs instead of the stored old-league replays.
- Local production HTTP checks: `/`, `/scanner`, `/market`, `/quant`, `/backtest`, `/sources`, `/api/market`, `/api/quant`, `/api/quant/backtest`, `/api/backtest` all returned 200 with the current cache and separately with an empty directory. Empty quant/strategy replay responses contain no fabricated trades. Both temporary verification servers were stopped afterward; OrbStack/Postgres remain running.
- Actual current cache produces 35 strategy candidates at top=250 and 400 evaluated quant trades over five windows at the existing defaults. These are research outputs, not execution or profitability evidence.
- History labels cover September 4–8 and are all daily midnight timestamps. A check against the exact September 4 20:00 UTC launch instant therefore failed for the first-day bucket; this was investigated rather than silently discarding data. The feed is explicitly scoped to Forbidden Rites, but the precise within-day availability of daily prices is unverified. No intraday timing semantics were changed.
- CodeGraph synchronized. Original user `next-env.d.ts` edit restored and excluded. No production deployment, schema redesign, database deletion, new dependency, strategy formula change, or automated trading.
- Safe measured cuts above are complete. Remaining source coverage, hourly strategy-history reconstruction, and higher-risk DB changes require upstream evidence or a separately authorized scope; they are not hidden behind synthetic data or relaxed checks.
