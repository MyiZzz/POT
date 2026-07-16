# Ponytail refactor checkpoint — 2026-07-16

## Scope

- Active requirement: refactor and optimize the existing project with verified Git checkpoints and multi-agent audits.
- `goal.md` is not present and is not a source of requirements.
- Vercel actions are out of scope while quota is exhausted. Static configuration may be prepared, but no deploy, remote build, or Vercel API call is allowed.
- Preserve public CLI, API, UI, CSV/Markdown, database, and strategy behavior unless a change is explicitly approved.

## Baseline

- Branch: `codex/medium-ponytail-refactor` at `dd1f9ea`, initially equal to `origin/codex/medium-ponytail-refactor`.
- CodeGraph: 159 files, 4,415 nodes, 13,854 edges; index current.
- Source: 33,103 lines; 31,046 non-empty lines.
- Tests: 20,165 lines before the first slice.
- Local Postgres: healthy; 18 public tables; migrations `0001` and `0002` applied.
- Cache/warehouse: same latest snapshot and hash, with more historical rows in the warehouse. No cache or warehouse write was performed to remove that drift.

## Slice 1 — deterministic test storage

### Root cause

`tests/unit/cli.test.ts` launched real CLI refreshes against the repository file cache. On 2026-07-16 both POE2Scout `/Leagues` and `/SnapshotPairs` returned HTTP 404, so the test overwrote all three ignored `data/*.json` files with a degraded state. Later CLI and strategy API tests then observed empty strategy and backtest collections. Test order determined the result.

### Changes

- `src/lib/storage/fileStore.ts`: allow callers to supply `POE2ARB_DATA_DIR`; default storage remains `<cwd>/data`.
- `tests/unit/cli.test.ts`: give every CLI subprocess an isolated fixture-backed data directory and remove it after the command.
- `tests/unit/strategies.test.ts`: mock route storage with `fixtureMarketState` and make the empty-result CSV case explicit with a missing source filter.
- Live refresh audit now accepts zero exchange pairs while still requiring a non-negative count, snapshots, and a snapshot hash.

### Delta

- Source: 0 net lines; remains 33,103 total / 31,046 non-empty.
- Tests: +16 net lines; 20,181 total.
- Dependencies: unchanged.
- Runtime behavior: unchanged unless `POE2ARB_DATA_DIR` is explicitly set.

### Verification

- `npm test -- tests/unit/cli.test.ts -t 'reports data refresh JSON as a compact audit summary'`: 1 passed; original red loop fixed.
- `npm test -- tests/unit/cli.test.ts tests/unit/strategies.test.ts`: 124 passed.
- `npm run typecheck`: passed, 2.38 s.
- `npm run lint`: passed, 4.57 s.
- `npm test`: 40 files / 530 tests passed, 34.91 s.
- `npm run build`: passed, 5.21 s; 17 static pages generated.
- Repository `data/*.json` mtimes were identical before and after the full test run.

### Risks

- POE2Scout remains externally unavailable at the previously configured API paths. This slice isolates tests; it does not hide or repair upstream availability.
- The ignored local cache remains degraded from the pre-fix test run. It was not restored because cache refresh/sync was not requested.

## Slice 2 — DB comparison payload reuse

### Changes

- `compareLocalToDatabase` now builds one payload for unavailable warehouse states and one for available warehouse states.
- Every status branch still owns its original status, note, action items, and branch priority.
- `schema_incomplete` still replaces `missingTables`; failed ingestion still uses its dedicated two-item recovery guidance.
- Public JSON field order remains `status`, common comparison fields, `notes`, then `actionItems`.

### Delta

- `src/lib/db/audit.ts`: 33 insertions / 98 deletions; net `-65` lines.
- Source: 33,038 total / 30,981 non-empty lines.
- Dependencies and runtime queries: unchanged.

### Verification

- `npm test -- tests/unit/db.test.ts tests/unit/phaseVerification.test.ts`: 103 passed.
- `npm run typecheck`: passed.
- `npm run lint`: passed, 5.63 s.
- `npm test`: 40 files / 530 tests passed, 33.04 s.
- `npm run build`: passed, 7.80 s.
- `npm run cli -- data audit --local --format json`: passed with the existing public field order.
- Independent DB-agent diff review: no semantic difference in branch priority, missing-table handling, ingestion-failure guidance, or JSON keys.

### Risks

- This is object construction reuse only. It does not merge status decisions or user-facing guidance.

## Slice 3 — shared backtest persistence transaction

### Changes

- Standard and quant backtests now share one private transaction for migration checks, run upsert, stale-trade pruning, trade upserts, commit, and rollback.
- Public functions still produce their own run IDs, payloads, timestamps, realms, strategy/signal IDs, and ROI fields.
- Identical public option/result types remain exported as aliases.
- Added a characterization that forces a trade insert failure and proves the persistence transaction rolls back without committing.

### Delta

- `src/lib/db/researchStore.ts`: 49 insertions / 90 deletions; net `-41` source lines.
- `tests/unit/db.test.ts`: +24 lines for the rollback client and assertion.
- Source: 32,997 total / 30,944 non-empty lines; tests: 20,205 lines.
- Queries, migrations, dependencies, and public types: unchanged.

### Verification

- Rollback characterization on the old implementation: 1 passed.
- `npm test -- tests/unit/db.test.ts`: 53 passed.
- `npm run typecheck`: passed.
- `npm run lint`: passed, 5.23 s.
- `npm test`: 40 files / 531 tests passed, 32.45 s.
- `npm run build`: passed, 7.24 s.
- Independent data-agent review found the same run/prune/trade SQL, positional parameters, transaction boundaries, and type shapes.

### Risks

- The shared helper captures the stable POJO fields before awaiting migrations. Concurrent mutation of an input object during persistence is not a supported caller contract.

## Slice 4 — linear market grouping and recipe lookup

### Changes

- Market summaries and name-based snapshot groups now append to their existing buckets instead of copying the full bucket for every snapshot.
- Recipe scanning reuses the name groups it already builds instead of rebuilding the entire snapshot index twice per recipe.
- Removed the resulting one-call `findBestSnapshotByName` wrapper.
- An attempted `latestSnapshot` sort-to-reduce change was rejected after the audit agent proved it can choose a different item when valid and invalid timestamps are mixed. The original sort remains intact.

### Delta

- Three source files: 10 insertions / 10 deletions; zero net source lines.
- Source: 32,997 total / 30,945 non-empty lines; tests remain 20,205 lines.
- The grouping and lookup hot path changes from repeated bucket copies and repeated full regrouping to linear grouping plus constant-time lookups.

### Performance

- Fixed synthetic input: 900 snapshots, 120 recipes, 120 returned strategies, 10 measured runs after one warm-up.
- Median recipe scan: 46.334 ms before; 12.706 ms after (`3.65x`, about 72.6% lower).
- Serialized output SHA-256 stayed exactly `a232dc540849933cbe103ac16c3e6f48ed40f2c3f2881247c11b71b95de1b23b`.

### Verification

- `npm test -- tests/unit/marketBrowser.test.ts tests/unit/strategies.test.ts tests/unit/quantSignals.test.ts`: 95 passed.
- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm test`: 40 files / 531 tests passed.
- `npm run build`: passed; 17 static pages generated.
- Independent strategy-agent review proved Map key/bucket order, `pickBestSnapshot` inputs, source/confidence/time precedence, and stable-tie behavior are preserved.

### Risks

- `pickBestSnapshot` still copies and sorts each matched bucket. This preserves its full ordering contract; replacing it needs a separate characterization for invalid timestamps and stable ties.

## Slice 5 — quota-safe Vercel pre-deployment wiring

### Changes

- Kept the `main` push trigger so GitHub Actions still runs install, typecheck, lint, tests, and the local Next.js production build.
- Gated the deployment configuration check plus all three Vercel CLI steps to `workflow_dispatch` events.
- Preserved the pinned `vercel@54.14.5` prebuilt flow and its existing secret/variable guard for use after quota is restored.
- Updated the deployment guide and static workflow test to state the automatic-verification/manual-deployment boundary.

### Delta

- Workflow: 4 insertions / 3 deletions; net `+1` line.
- Documentation and test: 9 insertions / 4 deletions; net `+5` lines.
- Dependencies, application source, Vercel project settings, and runtime configuration: unchanged.

### Verification

- Red characterization: the new manual-deployment contract failed against the original automatic Vercel steps.
- `npm test -- tests/unit/vercelConfig.test.ts`: 6 passed.
- Parsed the workflow with the installed YAML parser and proved it has both triggers while all four Vercel-specific steps include a `workflow_dispatch` condition.
- `npm run typecheck` and `npm run lint`: passed.
- `npm test`: 40 files / 531 tests passed.
- `npm run build`: passed in 4.88 s; 17 static pages generated.
- No Vercel CLI, API, workflow dispatch, remote build, or deployment was executed.

### Risks

- Repository workflow guards do not disable Vercel's native Git Integration; that control-plane setting remains untouched.
- Existing queued/running workflow jobs are not cancelled by this file change. Manual dispatch from a non-`main` ref remains possible, matching the previous workflow behavior.

## Slice 6 — single source-health response path

### Changes

- The sources API now chooses live or cached health data once, then reuses one JSON/Markdown/CSV response path.
- Added cached and live JSON characterizations that lock the public response as a bare array.
- Unknown formats still return before either storage or live source validation is awaited.

### Delta

- `src/app/api/sources/route.ts`: 6 insertions / 14 deletions; net `-8` source lines.
- `tests/unit/sourcesApi.test.ts`: `+12` lines and two JSON cases.
- Source: 32,989 total / 30,937 non-empty lines; tests: 20,221 lines.

### Verification

- Characterization passed against the original two-branch implementation.
- `npm test -- tests/unit/sourcesApi.test.ts tests/unit/sourceReports.test.ts`: 8 passed.
- `npm run typecheck` and `npm run lint`: passed.
- `npm test`: 40 files / 533 tests passed.
- `npm run build`: passed in 5.35 s; 17 static pages generated.
- Independent API-agent review confirmed short-circuit order, one selected async call, bare-array JSON, Markdown/CSV bytes, and attachment names are unchanged.

### Risks

- The response path remains route-local because the existing report helpers already own formatting; adding a generic response callback abstraction would increase code and indirection.

## Slice 7 — shared missing-asset CSV formatter

### Changes

- Exported the existing `assetNotFoundCsv` formatter and deleted the identical research/history pass-through aliases.
- Both market API routes and both CLI report commands now call the shared formatter directly.
- Route-owned 404 status codes and research/history attachment names remain separate.
- Added one parameterized CLI characterization for the two missing-asset CSV commands.

### Delta

- Application source: 8 insertions / 16 deletions; net `-8` lines.
- `tests/unit/cli.test.ts`: `+8` lines and two cases.
- Source: 32,981 total / 30,931 non-empty lines; tests: 20,229 lines.

### Verification

- `npm test -- tests/unit/marketApi.test.ts tests/unit/marketBrowser.test.ts tests/unit/cli.test.ts`: 115 passed before the added CLI characterization.
- `npm test -- tests/unit/cli.test.ts -t 'reports missing'`: 2 passed.
- Live local HTTP checks returned 404 for both routes, preserved `asset-research-not-found.csv` and `asset-history-not-found.csv`, and produced identical CSV bodies.
- `npm run typecheck` and `npm run lint`: passed.
- `npm test`: 40 files / 535 tests passed.
- `npm run build`: passed in 4.99 s; 17 static pages generated.
- Independent API-agent review confirmed all four callers preserve parameters, status/content type, attachment names, CLI output, and trailing newlines.

### Risks

- The removed named exports could affect unsupported direct source importers outside this repository. The package is private, has no package exports or barrel, and repository-wide search found no remaining references.

## Slice 8 — shared refresh success response

### Changes

- Manual and cron refresh routes now reuse `refreshSuccessResponse` beside their existing shared failure response.
- The helper reads the completed refresh result only; authorization, refresh options, persistence execution, and try/catch boundaries remain in each route.
- Manual responses retain `edgeCount`, including zero; cron responses continue to omit it.
- Persistence is passed through unchanged, including optional run IDs and row summaries.

### Delta

- Application source: 21 insertions / 27 deletions; net `-6` lines.
- `tests/unit/refreshRoutes.test.ts`: 67 insertions / 30 deletions; net `+37` lines for a shared success fixture, manual success characterization, exact shapes, key order, zero-edge handling, and persistence passthrough.
- Source: 32,975 total / 30,924 non-empty lines; tests: 20,266 lines.

### Verification

- The manual success characterization passed against the original route implementation before extraction.
- `npm test -- tests/unit/refresh.test.ts tests/unit/refreshRoutes.test.ts`: 17 passed.
- `npm run typecheck` and `npm run lint`: passed.
- `npm test`: 40 files / 536 tests passed.
- `npm run build`: passed in 4.97 s; 17 static pages generated.
- Independent API-agent review confirmed field order, zero-value handling, authorization order, refresh options, and persistence passthrough.

### Risks

- The optional numeric parameter exists only for the one route-specific field. It deliberately checks `undefined` rather than truthiness so a valid zero edge count remains present.

## Slice 9 — raw-sample audit without persistence hashes

### Changes

- `auditLocalMarketState` now counts and groups `state.rawSamples` directly.
- Removed its call to `rawSampleRowsFromState`, which is a one-to-one persistence mapping that computes a SHA-256 for every sample.
- The persistence path still uses `rawSampleRowsFromState` and `rawSampleHash`; database deduplication behavior is unchanged.

### Delta

- `src/lib/db/audit.ts`: 2 insertions / 4 deletions; net `-2` source lines.
- Source: 32,973 total / 30,922 non-empty lines; tests remain 20,266 lines.
- Removes one object allocation and one SHA-256 calculation per raw sample from every local data audit.

### Performance

- Fixed synthetic input: 20,000 raw samples, 15 measured audits after one warm-up.
- Median local audit: 9.152 ms before; 0.573 ms after (`15.97x`, about 93.7% lower).
- Serialized audit SHA-256 stayed exactly `406fec4e2643e45612c50b489bd0654334414ac9befde29f659cdaa3bae06afa`.

### Verification

- `npm test -- tests/unit/db.test.ts`: 53 passed, including raw-sample counts and source grouping.
- `npm run typecheck` and `npm run lint`: passed.
- `npm test`: 40 files / 536 tests passed.
- `npm run build`: passed in 5.02 s; 17 static pages generated.
- `npm run cli -- data audit --local --format markdown`: passed against the healthy local database in 10.36 s and reported the pre-existing `stale_remote` cache/warehouse drift without writing data.
- Independent DB-agent review confirmed the removed mapping is strictly one-to-one and preserves `sourceId` without filtering, sorting, or deduplication.

### Risks

- Inputs that violate `MarketState` with throwing getters, Symbols, or a non-array `rawSamples` value may fail at a different point. Those values are outside the typed cache contract; normal missing fields were not validated by the removed hash operation either.

## Slice 10 — single phase-verification check list

### Changes

- `buildPhase1VerificationReport` now assembles one check list for local and full scopes instead of constructing a local list and then discarding it in full mode.
- Three conditional slots preserve the original differences: migration dry runs, remote sync audit, and the production-only deployment/scheduler/cron tail.
- Contract checks still use the local migration in local scope and the remote migration in full scope; the final unit-test check still receives the original scope.
- Added exact local and full check-ID order characterizations.

### Delta

- `src/lib/ingestion/phase1Verification.ts`: 24 insertions / 47 deletions; net `-23` source lines.
- `tests/unit/phaseVerification.test.ts`: `+2` lines.
- Source: 32,948 total / 30,897 non-empty lines; tests: 20,268 lines.
- Full-mode report construction no longer builds and discards the complete local check list.

### Verification

- The two new exact-order characterizations passed against the original implementation before the refactor.
- `npm test -- tests/unit/phaseVerification.test.ts`: 51 passed.
- Canonical local and full check-ID sequences were identical before and after the refactor.
- `npm run typecheck` and `npm run lint`: passed.
- `npm test`: 40 files / 536 tests passed in 30.43 s.
- `npm run build`: passed in 5.39 s; 17 static pages generated.
- `npm run cli -- phase verify --local-only --include-unit-tests --format markdown`: command passed in 42.84 s and its bounded suite passed 23 files / 418 tests. The read-only report remained blocked by the existing POE2Scout HTTP 404 and incomplete live/cache coverage; no cache or database rows were written.
- Independent DB/CLI-agent review confirmed the exact local/full migration, optional evidence, sync, production-tail, unit command/status, summary, and rendering-order contracts.
- The running local server remained on PID 30405; `/`, `/sources`, and `/strategies/placeholder` returned HTTP 200 after the build.

### Risks

- The array order is a public report-order contract. The exact-ID tests intentionally make future insertions explicit.
- Optional evidence checks remain spread in their original positions; this slice does not turn report construction into a generic rule table.

## Slice 11 — shared ordered quant-link serializer

### Changes

- Added one `quantSignalHref` serializer that preserves caller-provided parameter order, omits only `undefined`, keeps empty-string values, and returns the bare path when no parameters remain.
- Dashboard retains its four exported family/category/label/preset wrappers and now shares one private handoff helper; only dashboard backtest links append `runType=quant-backtest`.
- The Quant page's filter, preset, and state/export links now use the shared serializer while preserving their original key order and label normalization.
- Backtest shares the serializer only for quant replay links. Warehouse, run-history, export, and locale links remain separate because their contracts differ.
- Added a direct characterization for undefined versus empty values, empty queries, and spread-overwrite key order.

### Delta

- Four source files: 59 insertions / 98 deletions; net `-39` source lines.
- `tests/unit/quantSignals.test.ts`: `+9` lines and one test.
- Source: 32,909 total / 30,856 non-empty lines; tests: 20,277 lines.
- Dependencies and rendered query values are unchanged.

### Verification

- Before the refactor, `npm test -- tests/unit/dashboard.test.ts tests/unit/quantPage.test.ts tests/unit/backtestPage.test.ts`: 26 passed.
- `npm test -- tests/unit/dashboard.test.ts tests/unit/quantPage.test.ts tests/unit/backtestPage.test.ts tests/unit/quantSignals.test.ts`: 68 passed.
- TypeScript, `npm run lint`, and `git diff --check`: passed.
- `npm test`: 40 files / 537 tests passed in 31.10 s.
- `npm run build`: passed in 4.82 s; 17 static pages generated.
- The running server remained on PID 30405; `/quant`, `/backtest`, and `/` returned HTTP 200 after the build.
- Independent UI/API-agent review confirmed dashboard `runType`, locale handling, filter/preset priority, label normalization, empty-value behavior, and exact Quant/Backtest parameter order. It also verified that spreading `extra` over `top` keeps the original key position.

### Risks

- Parameter insertion order is observable in rendered href bytes. Callers therefore pass ordered object literals, and existing page tests assert the important hrefs exactly.
- The shared helper intentionally does not infer filters, locales, presets, or run types; those behavior decisions remain at each caller.

## Slice 12 — managed refresh-test environment cleanup

### Changes

- Replaced three hand-written `process.env` snapshot/restore blocks in `refresh.test.ts` with Vitest `vi.stubEnv` calls.
- Missing variables still use `undefined`, which deletes the property rather than writing the string `"undefined"`.
- Added one file-scoped `afterEach` cleanup so inherited values, inherited empty strings, and absent variables are restored immediately after every test, including failed assertions.
- Rejected the broader `unstubEnvs` configuration option because Vitest 4.1.8 applies it before the next test rather than in the current test's cleanup phase.

### Delta

- `tests/unit/refresh.test.ts`: 40 insertions / 101 deletions; net `-61` test lines.
- Source remains 32,909 total / 30,856 non-empty lines; tests: 20,216 lines.
- Test cases, assertions, runtime source, and dependencies are unchanged.

### Verification

- Before and after the change, `refresh.test.ts` passed 12 tests with sentinel inherited values for storage, blob, Vercel, database, and refresh-secret variables.
- Direct TypeScript, `npm run lint`, and `git diff --check`: passed.
- `npm test`: 40 files / 537 tests passed in 31.24 s.
- `npm run build`: passed in 4.99 s; 17 static pages generated.
- Independent test-agent review confirmed every storage/blob/Vercel transition, the required-persistence missing-DB path, the CRON secret path, first-stub ambient capture, and immediate cleanup semantics.
- The running local server remained on PID 30405 and `/` returned HTTP 200 after the build.

### Risks

- Environment stubs are process-global within a Vitest worker. This file has no concurrent tests, and explicit `afterEach` cleanup keeps the original sequential isolation contract.
- Other test files still contain manual environment restoration and are intentionally left for separate, scoped slices.

## Slice 13 — managed refresh-route environment cleanup

### Changes

- Replaced five repeated `CRON_SECRET` save/restore `try/finally` blocks in `refreshRoutes.test.ts` with per-test `vi.stubEnv` calls.
- One suite-level `afterEach` now restores the exact inherited secret state after successful requests, rejected refreshes, route exceptions, or assertion failures.
- Mock reset, mock resolve/reject setup, request URLs and headers, route calls, response assertions, and their order remain unchanged.

### Delta

- `tests/unit/refreshRoutes.test.ts`: 94 insertions / 135 deletions; net `-41` test lines.
- Source remains 32,909 total / 30,856 non-empty lines; tests: 20,175 lines.
- The two managed environment-cleanup slices now remove 102 test lines in total.

### Verification

- Before and after the change, `CRON_SECRET=inherited npm test -- tests/unit/refreshRoutes.test.ts`: 5 passed.
- Direct TypeScript, `npm run lint`, and `git diff --check`: passed.
- `npm test`: 40 files / 537 tests passed in 29.69 s.
- `npm run build`: passed in 4.99 s; 17 static pages generated.
- Independent test-agent diff review confirmed all five secret, mock, request, response, error-redaction, and failure-cleanup paths are equivalent.

### Risks

- This suite is sequential. Any future `it.concurrent` case that mutates `CRON_SECRET` must use a different isolation design.
- Cleanup remains explicit instead of relying on Vitest's global `unstubEnvs` timing.

## Slice 14 — managed source/storage/API test environments

### Changes

- `sources.test.ts` now uses `vi.stubEnv` for its repeated timeout/retry transitions and one top-level env cleanup hook; its existing nested global-fetch cleanup hooks remain independent.
- `fileStore.test.ts` folds env restoration into its existing timer/mock/module cleanup hook and stubs storage/blob values before the same dynamic imports as before.
- `backtestApi.test.ts` uses `undefined` stubs to delete both database URLs before every test and restores the exact inherited state afterward.
- Removed defensive `BLOB_STORE_ID` capture/restore code from file-store tests because neither the tests nor storage source write that variable.

### Delta

- Three test files: 27 insertions / 76 deletions; net `-49` test lines.
- Source remains 32,909 total / 30,856 non-empty lines; tests: 20,126 lines.
- Managed environment-cleanup slices now remove 151 test lines in total.

### Verification

- Before and after the change, the three-file suite passed 40 tests with safe inherited sentinel values, including an inherited empty `BLOB_STORE_ID` and configured remote/local database URLs.
- Direct TypeScript, `npm run lint`, and `git diff --check`: passed.
- `npm test`: 40 files / 537 tests passed in 31.97 s.
- `npm run build`: passed in 4.96 s; 17 static pages generated.
- Independent test-agent diff review confirmed source env transition order, nested-hook independence, file-store cleanup order and dynamic-import timing, unused `BLOB_STORE_ID` restoration, and both absent-DB route paths.

### Risks

- A pre-change run with inherited `POE2ARB_FETCH_RETRIES=3` made an existing paginated-source failure test exhaust its 5 s timeout. This slice preserves that ambient-env behavior instead of silently changing test semantics; deterministic source-suite defaults are a separate candidate.
- These suites remain sequential and must not share env stubs with future concurrent tests.

## Slice 15 — completed DB/phase test environment cleanup

### Changes

- DB tests now use one suite cleanup hook for remote/local URL, pool-size, migration dry-run, and cron-secret stubs.
- Phase-verification tests use the same explicit cleanup pattern for their missing-secret production-evidence case.
- Every prior delete uses `vi.stubEnv(name, undefined)`; configured values, URL masking, pool transitions, migration evidence, cron readiness, and production-smoke assertions are unchanged.
- Repository test search now finds no direct `process.env` mutation or hand-written restoration. CLI tests still read the parent env only to construct an isolated child-process env and were deliberately not migrated.

### Delta

- Two test files: 141 insertions / 205 deletions; net `-64` test lines.
- Source remains 32,909 total / 30,856 non-empty lines; tests: 20,062 lines.
- All four managed environment-cleanup slices remove 215 test lines in total.

### Verification

- Six env-specific cases passed before and after the change under configured inherited database, pool, and secret sentinel values.
- `npm test -- tests/unit/db.test.ts tests/unit/phaseVerification.test.ts`: 104 passed.
- Direct TypeScript, `npm run lint`, and `git diff --check`: passed.
- `npm test`: 40 files / 537 tests passed in 31.73 s.
- `npm run build`: passed in 5.54 s; 17 static pages generated.
- Independent test-agent review confirmed database URL masking, pool unset/configured transitions, local migration dry-run absence, both cron-secret branches, production evidence, cleanup of failures, and no effect on non-env tests.

### Risks

- The DB and phase suites are sequential; future concurrent tests must not mutate their shared worker environment.
- The CLI child-process environment remains purpose-built and is not interchangeable with in-process `stubEnv` cleanup.

## Slice 16 — linear Postgres pull grouping

### Changes

- Postgres item-history pull now appends to each existing asset bucket instead of copying the complete bucket for every row.
- Latest pulled snapshot time is selected with a finite-aware single-pass maximum instead of allocating a timestamp array and spreading it into `Math.max`.
- `mergeHistory` remains unchanged and still owns invalid-point filtering, time-key replacement, cutoff handling, and ascending output order.
- Strengthened the warehouse reconstruction test to require the multi-point Storm Rune history values and order to equal the source fixture exactly.

### Delta

- `src/lib/db/postgresPull.ts`: 8 insertions / 3 deletions; net `+5` source lines.
- `tests/unit/db.test.ts`: `+2` lines.
- Source: 32,914 total / 30,861 non-empty lines; tests: 20,064 lines.
- History grouping changes from repeated bucket copies to linear append and the latest-time path no longer risks argument-spread limits.

### Performance

- Fixed public pull input: one snapshot with 8,000 history rows for the same asset, 7 measured runs after warm-up.
- Median `pullMarketStateWithClient`: 29.014 ms before; 7.053 ms after (`4.11x`, about 75.7% lower).
- Rebuilt history length stayed 8,000, refreshed time stayed `2026-01-02T00:00:00.000Z`, and serialized state SHA-256 stayed exactly `94bd0d4420dc002af6c4bede66c50fd38909dad697844bdf65a3859e757aa56b`.
- Independent direct-loop measurement found the 10,000-row grouping step 304.6x faster; at 200,000 timestamps the old spread raised `RangeError` while the single-pass maximum completed.

### Verification

- The exact Storm Rune history characterization passed against the original implementation before the source change.
- `npm test -- tests/unit/db.test.ts tests/unit/syncPull.test.ts`: 73 passed.
- Direct TypeScript, `npm run lint`, and `git diff --check`: passed.
- `npm test`: 40 files / 537 tests passed in 31.23 s.
- `npm run build`: passed in 5.36 s; 17 static pages generated.
- Independent DB-agent review confirmed asset row order, Map ownership, history merge/tie behavior, empty/all-invalid fallback, negative timestamps, ISO normalization, and the large-array reliability improvement.
- No database connection or write was used by the benchmark or tests.

### Risks

- The clear mutation-based grouping code is five source lines larger than the copy expression; the measured complexity and reliability gain justifies that local increase.
- SQL ordering and merge semantics remain the source of public history ordering and were not modified.

## Slice 17 — shared data-audit and sync-status orchestration

### Changes

- Merged the duplicated `data audit` and `sync status` command branches without adding a helper or another abstraction layer.
- The shared branch still loads the cache once, selects single versus multi-target audit exactly once, builds the same CLI report, and preserves the JSON/CSV/Markdown render inputs.
- Kept the intentional default difference: targetless `data audit` remains cache-only, while targetless `sync status` still compares the remote warehouse.
- Added characterization for both targetless commands and for remote-primary aliases when `sync status` audits both warehouses.

### Delta

- `src/cli/index.ts`: 5 insertions / 20 deletions; net `-15` source lines.
- `tests/unit/cli.test.ts`: `+50` lines and two behavior-contract tests.
- Source: 32,899 total / 30,847 non-empty lines; tests: 20,114 lines.
- Flags, target priority, report shapes, output bytes, error boundaries, dependencies, and database behavior are unchanged.

### Verification

- The two new characterizations passed against the original implementation before the command branches were merged.
- `npm test -- tests/unit/cli.test.ts`: 89 passed.
- TypeScript, `npm run lint`, and `git diff --check`: passed.
- `npm test`: 40 files / 539 tests passed in 31.21 s.
- `npm run build`: passed; all 17 static pages generated.
- Read-only local `data audit` and `sync status` both completed successfully against the configured local Postgres warehouse; each reported the existing cache/warehouse drift and wrote no rows.
- Independent CLI/DB-agent review confirmed flag validation priority, target order, default semantics, aliases, all three formats, cache errors, and exit codes.
- The running server remained on PID 30405 with cwd `/Users/myiz/POT`; `/`, `/sources`, and `/strategies/placeholder` returned HTTP 200 after the build.

### Risks

- Targetless `data audit` continues to emit the legacy JSON `target: remote` field while omitting database comparison fields. This odd but public shape is explicitly preserved by the new test.
- The shared `group === "sync"` default is safe only inside the restricted two-command branch; the union condition and characterization keep that boundary visible.

## Slice 18 — deterministic source-adapter test environment

### Changes

- Source-adapter tests now pin fetch timeout and retry overrides before every case and restore the exact inherited environment afterward.
- Adapter fixtures use `1000ms` and zero retries; the dedicated HTTP-configuration test still explicitly covers configured values, clamps, invalid values, and production fallbacks `20000ms / 2 retries`.
- Production source code, fetch defaults, backoff behavior, request headers, adapter output, and dependencies are unchanged.

### Delta

- `tests/unit/sources.test.ts`: 6 insertions / 1 deletion; net `+5` test lines.
- Source remains 32,899 total / 30,847 non-empty lines; tests: 20,119 lines.
- Runtime source delta: zero.

### Verification

- Before the change, `POE2ARB_FETCH_TIMEOUT_MS=60000 POE2ARB_FETCH_RETRIES=3` made the paginated 5xx fixture fail at the 5 s Vitest timeout.
- With the same hostile environment, the paginated case passed in 12 ms and all 27 source tests passed in 29 ms.
- TypeScript, `npm run lint`, and `git diff --check`: passed.
- `npm test`: 40 files / 539 tests passed.
- `npm run build`: passed; all 17 static pages generated.
- Independent source-test-agent review also passed the configuration and pagination cases with retries set to 5, confirmed Vitest's ambient-value restoration order, and found no test that depends on implicit retry counts.
- The running server remained on PID 30405; `/` and `/sources` returned HTTP 200 after the build.

### Risks

- A future test that specifically covers retries must set a non-zero retry value explicitly and should use fake timers rather than real backoff delays.
- Timeout pinning currently has no effect on the immediate fetch mocks, but prevents future abort-aware slow mocks from inheriting a machine-specific value.

## Slice 19 — shared Scanner dry-run orchestration

### Changes

- Added one `runScannerDryRun` orchestration path for scanner pages and strategy APIs, replacing four copies of filter, graph-cap, top/pool, dry-run, and filter/slice assembly.
- Scanner page and strategies API retain a default top of 20; strategy detail page and API still pass 50 explicitly.
- Pool remains at least top, percentage filters retain their exact decimal conversions, graph caps retain their key names, and candidate versus filtered pools retain their original consumers.
- Strategy detail page still reruns only when a query key other than `lang` exists; its unfiltered candidate pool still feeds benchmark evidence.

### Delta

- Five source files: 51 insertions / 97 deletions; net `-46` source lines.
- Two test files: 57 insertions / 21 deletions; net `+36` test lines and one new equivalence test.
- Source: 32,853 total / 30,801 non-empty lines; tests: 20,155 lines.
- Public routes, response fields, filenames, status codes, rendered links, scan ordering, strategy math, and dependencies are unchanged.

### Verification

- Before the refactor, the four page/API/filter test files passed 54 tests.
- The first post-refactor run exposed an implementation-coupled page spy. Work stopped; the test was moved to the shared boundary and a direct old-options equivalence characterization was added.
- The strengthened test compares the complete `runDryRun` result with all five filter options and both graph caps, the exact filter/slice result, default top 20, explicit fallback 50, and pool promotion to top.
- `npm test -- tests/unit/scannerPage.test.ts tests/unit/strategyDetailPage.test.ts tests/unit/strategies.test.ts tests/unit/strategyFilters.test.ts`: 55 passed.
- TypeScript, `npm run lint`, and `git diff --check`: passed.
- `npm test`: 40 files / 540 tests passed in 32.96 s.
- `npm run build`: passed with the same production diff; all 17 static pages generated.
- Independent UI/API-agent review compared all four call sites, raised the missing direct equivalence characterization, and confirmed that the added test closed the only finding.
- The running server remained on PID 30405; filtered `/scanner` and missing-strategy detail pages returned HTTP 200 after the build.

### Risks

- `runScannerDryRun` is an internal exported boundary shared by page and route code. Its direct equivalence test now makes option or pool semantics explicit before future edits.
- The helper intentionally does not absorb strategy lookup, family summaries, report formatting, or page-only rendering decisions.

## Slice 20 — serialize snapshot-hash rows once

### Changes

- Snapshot hashing now serializes each canonical row once before sorting instead of serializing both comparator operands on every comparison.
- The sorted serialized objects are joined with the exact JSON array delimiters used by `JSON.stringify` for the original plain records.
- Empty input, row multiplicity, locale-aware sort keys, canonical field order, input immutability, and SHA-256 output remain unchanged.
- Added a fixed-hash characterization with escaped quotes, backslashes, Unicode, embedded newlines, null fields, duplicate rows, and reversed input order.

### Delta

- `src/lib/db/snapshotHash.ts`: 2 insertions / 2 deletions; net zero source lines.
- `tests/unit/db.test.ts`: `+22` lines and one test.
- Source remains 32,853 total / 30,801 non-empty lines; tests: 20,177 lines.
- Hash algorithm, database schema, persisted values, dependencies, and public report shapes are unchanged.

### Performance

- Fixed public input: 20,000 database market-snapshot hash rows, 7 measured runs after warm-up.
- Median `databaseSnapshotHashFromRows`: 114.19 ms before; 39.58 ms after (`2.88x`, about 65.3% lower).
- Every run returned the exact same SHA-256 before and after: `9230e6806a159c289efa153d375a19d096d1ec0874e3529f0aabf8f5977a7521`.
- Independent comparator-focused measurement found 49.12 ms before and 10.49 ms after (`4.68x`).

### Verification

- The fixed special-value SHA `0139c002b4f104a51c90dd1aabaf85f69c6969d052214fe523a753dd5bb6ecfb` passed against the original implementation before the source change.
- `npm test -- tests/unit/db.test.ts`: 54 passed.
- TypeScript, `npm run lint`, and `git diff --check`: passed.
- `npm test`: 40 files / 541 tests passed in 32.04 s.
- `npm run build`: passed; all 17 static pages generated.
- Independent DB-agent review proved the old and new JSON array bytes equivalent for the private plain `HashRecord<string | null>` boundary and found 5,000 randomized escaped/null/duplicate/order cases byte-identical without input mutation.
- The running server remained on PID 30405; `/` and `/sources` returned HTTP 200 after the build.

### Risks

- The non-null assertion on `JSON.stringify` relies on the private boundary receiving only plain object literals with string/null values. Both callers construct exactly those records in this file, and the type plus characterization lock that assumption.
- This slice deliberately keeps `localeCompare`; replacing it with code-unit comparison would change the existing ordering contract for some strings.

## Slice 21 — compute observed market age once per quant report

### Changes

- Quant report generation now computes the observed market age once and passes it through the signal-family assembly instead of rescanning all snapshot and history timestamps once per asset.
- The standalone `buildQuantSignalsForAsset` path keeps the existing default calculation, including its early return when the requested asset is missing.
- Signal ordering, scores, labels, reasons, metrics, report fields, option filters, and serialized report bytes are unchanged.
- Added a fixed full-report SHA characterization and exact shared season-age assertions before changing the implementation.

### Delta

- `src/lib/quant/signals.ts`: 5 insertions / 3 deletions; net `+2` source lines.
- `tests/unit/quantSignals.test.ts`: `+11` lines and one characterization test.
- Source: 32,855 total / 30,803 non-empty lines; tests: 20,188 lines.
- Public routes, data contracts, strategy math, persistence, dependencies, and Vercel configuration are unchanged.

### Performance

- Fixed public input: 120 assets with 84 history points each (10,080 history rows), report top 300, 7 measured runs after warm-up.
- Median `buildQuantSignalReport`: 139.44 ms before; 14.41 ms after (`9.68x`, about 89.7% lower).
- All 300 returned signals and the full serialized report remained byte-identical; every run produced SHA-256 `118618de145279288530ab1089e902a095ead19785789ec06e702711c5425227`.

### Verification

- The fixed fixture report SHA `b5980437378713ec86c56208ce07e022d1ce30f32fefb71eb30f3f0a9f55bac0` and all 11 season metrics passed against the original implementation before the source change.
- `npm test -- tests/unit/quantSignals.test.ts`: 43 passed.
- TypeScript, `npm run lint`, and `git diff --check`: passed.
- `npm test`: 40 files / 542 tests passed in 30.55 s.
- `npm run build`: passed; all 17 static pages generated.
- Independent quant-agent review confirmed report and standalone paths, empty and zero-limit results, invalid timestamps, sorting, fields, and serialized output remain equivalent.
- The running server remained on PID 30405 with cwd `/Users/myiz/POT`; `/` and `/quant` returned HTTP 200 after the build.

### Risks

- The report-level value is safe to share because report generation is synchronous and reads one immutable state object; no call mutates timestamps between assets.
- Empty or zero-limit reports now perform one unused pure timestamp scan before returning the same empty result. Avoiding that scan would add branching for negligible benefit and no observable contract change.
- `next build` regenerated `next-env.d.ts`; the user's pre-existing local import was restored and remains excluded from this checkpoint.

## Slice 22 — share source response record-array validation

### Changes

- Moved the identical expected-record-array boundary check from the poe.ninja and POE2Scout adapters into their existing shared HTTP boundary module.
- Eleven call sites now reuse one implementation while every adapter-specific health status, error message, note, skipped-row count, and normalization step remains at its original call site.
- Null and missing fields remain empty but not malformed; other non-arrays remain malformed; arrays still retain every truthy object and count falsy or primitive rows as ignored.
- Added a pre-refactor characterization proving that a missing poe.ninja `lines` field produces the existing empty-lines health message rather than the malformed-field message.

### Delta

- Three source files: 12 insertions / 50 deletions; net `-38` source lines.
- `tests/unit/sources.test.ts`: `+17` lines and one characterization test.
- Source: 32,817 total / 30,770 non-empty lines; tests: 20,205 lines.
- Fetch behavior, retries, timeouts, source output, persistence, dependencies, and public contracts are unchanged.

### Verification

- Before the refactor, all 27 source-adapter tests and the new missing-field characterization passed against the duplicated implementations.
- `npm test -- tests/unit/sources.test.ts`: 28 passed.
- TypeScript, `npm run lint`, and `git diff --check`: passed.
- `npm test`: 40 files / 543 tests passed in 37.41 s.
- `npm run build`: passed; all 17 static pages generated.
- Independent source-agent review mapped all 11 call sites and found the old poe.ninja, old POE2Scout, and shared results deeply equal across 12 nullish, malformed, primitive, nested-array, and valid-record inputs.
- The running server remained on PID 30405 with cwd `/Users/myiz/POT`; `/` and `/sources` returned HTTP 200 after the build.

### Risks

- Arrays are objects in JavaScript, so nested arrays continue to pass the legacy record predicate. Tightening that predicate would be a behavior change and is deliberately outside this slice.
- `cleanOptionalStringArray` has different conversion semantics and remains separate.
- Type generation and the build regenerated `next-env.d.ts`; the user's pre-existing local import was restored and remains excluded from this checkpoint.

## Slice 23 — share Sources-page warehouse target rows

### Changes

- Replaced the duplicated remote/local database and sync JSX blocks with two ordered target tuples that reuse the same row definitions for each target.
- Preserved the target-major order exactly: 13 remote database rows, 13 local database rows, 11 cron rows, 9 remote sync rows, then 9 local sync rows.
- Every label, `n/a` fallback, comma/space join, delta field, direction, and value source remains unchanged; local warehouse hour intentionally still reads the comparison's `remoteLatestSnapshotHour` field.
- Dynamic labels render as one template string and stable target/suffix keys, avoiding new SSR text boundaries or React key warnings.

### Delta

- `src/app/sources/page.tsx`: 32 insertions / 48 deletions; net `-16` source lines.
- `tests/unit/sourcesPage.test.ts`: `+72` lines and one exact ordering/target-binding characterization.
- Source: 32,801 total / 30,754 non-empty lines; tests: 20,277 lines.
- Page routes, visible text, table DOM order, styles, data loading, APIs, dependencies, and Vercel configuration are unchanged.

### Verification

- The initial ordering, missing-value, and distinct migration-count characterization passed against the original static JSX before the source change; it was then strengthened with distinct remote/local sync statuses, action text, and warehouse hours.
- `npm test -- tests/unit/sourcesPage.test.ts`: 3 passed.
- TypeScript, `npm run lint`, and `git diff --check`: passed.
- `npm test`: 40 files / 544 tests passed in 36.22 s.
- `npm run build`: passed after the final label adjustment; all 17 static pages generated.
- Independent UI-agent review compared all 44 dynamic rows, their keys, the cron boundary, fallback operators, joins, and delta fields and found no blocking difference.
- The running server remained on PID 30405 with cwd `/Users/myiz/POT`; `/sources` returned HTTP 200 with 55 Warehouse rows from `remote migrations applied` through `local source health delta`.

### Risks

- The order contract is target-major rather than metric-major; the explicit two-element tuples and full label-order test prevent accidental remote/local interleaving.
- Positive, zero, and negative delta formatting stays in the unchanged `formatDelta` helper. This slice only changes which repeated JSX expression calls it.
- Type generation and the build regenerated `next-env.d.ts`; the user's pre-existing local import was restored and remains excluded from this checkpoint.

## Slice 24 — remove unused locale and direct ESLint declarations

### Changes

- Deleted the unreferenced `supportedLocales` value while preserving the `Locale` type and every locale resolver, link, label, and test.
- Removed the direct `@eslint/eslintrc` devDependency declaration from the manifest and root lockfile package metadata.
- Kept the installed `@eslint/eslintrc@3.3.5` lockfile node because `eslint@9.39.4` still requires it transitively.
- ESLint configuration, versions, scripts, application dependencies, and runtime code are unchanged.

### Delta

- `src/lib/i18n.ts`: 2 deletions; one non-empty source declaration removed.
- `package.json` and `package-lock.json`: one direct devDependency entry deleted from each.
- Source: 32,799 total / 30,753 non-empty lines; tests remain 20,277 lines.
- No test, route, output, data, schema, or deployment configuration changed.

### Verification

- CodeGraph plus repository-wide static, dynamic, and namespace import searches found no `supportedLocales` consumer and no direct `@eslint/eslintrc` or `FlatCompat` use.
- `npm ci --ignore-scripts --no-audit --no-fund` accepted the updated manifest and lockfile.
- `npm ls @eslint/eslintrc --all` reports only `eslint@9.39.4 -> @eslint/eslintrc@3.3.5`.
- `npm test -- tests/unit/i18n.test.ts`: 2 passed.
- TypeScript, `npm run lint`, and `git diff --check`: passed.
- `npm test`: 40 files / 544 tests passed in 31.42 s.
- `npm run build`: passed; all 17 static pages generated.
- Independent repo-hygiene agent confirmed the exact two-line lock/manifest delta and the remaining transitive dependency chain.
- `npm ci` replaced dependencies and stopped the previous dev child; the agent restarted it, and listener PID 77235 now owns `127.0.0.1:3000` with cwd `/Users/myiz/POT`. `/`, `/sources`, and `/?lang=zh-Hant` return HTTP 200.

### Risks

- This removes only a redundant direct declaration, not the package from the installation tree. If the project later imports `FlatCompat` directly, it must declare `@eslint/eslintrc` again.
- `npm uninstall --dry-run` unexpectedly rewrites manifests in this npm version and should not be used as a read-only package check.
- Type generation and the build regenerated `next-env.d.ts`; the user's pre-existing local import was restored and remains excluded from this checkpoint.

## Slice 25 — collapse pure CLI format dispatch branches

### Changes

- Collapsed the five remaining pure single-print JSON/CSV/Markdown branches into the entrypoint's existing conditional-expression pattern: ingestion status, source validation, data backfill, strategy benchmark, and standalone graph audit.
- Deleted the one-call `printStrategies` wrapper; the already-selected scan CSV and Markdown branches now call `strategiesCsv` and `strategiesMarkdown` directly.
- Removed the now-unused `Strategy` type import without adding a helper, export, abstraction, dependency, or format map.
- Commands with additional Markdown sections, persistence guidance, exit-code handling, or composite reports remain explicit and unchanged.

### Delta

- `src/cli/index.ts`: 8 insertions / 48 deletions; net `-40` source lines.
- Source: 32,759 total / 30,714 non-empty lines; tests remain 20,277 lines.
- CLI names, flags, validation priority, report builders, output bytes, trailing newlines, errors, exit codes, persistence, and dependencies are unchanged.

### Verification

- `npm test -- tests/unit/cli.test.ts`: 89 passed before and after the refactor.
- `npm test -- tests/unit/ingestionStatus.test.ts tests/unit/sourceReports.test.ts tests/unit/sourcesApi.test.ts tests/unit/strategies.test.ts`: 55 passed.
- Fixed local scan output remained byte-identical before and after: CSV SHA-256 `7a973d47133e32d8b81e05310efcb5ac495b2cf182798b54aa51a45925e1fd5a`; Markdown SHA-256 `130db860f9a2b5cd14a947e78286b66ae217ba069bd5f003b068d45514fdc7c1`.
- TypeScript, `npm run lint`, and `git diff --check`: passed.
- `npm test`: 40 files / 544 tests passed in 28.29 s.
- `npm run build`: passed; all 17 static pages generated.
- Independent CLI agent identified the exact five eligible branches, traced formatter coverage, and confirmed the conditional operands preserve lazy evaluation and one-print newline behavior.
- The running server remained on PID 77235 with cwd `/Users/myiz/POT`; `/` and `/scanner` returned HTTP 200 after the build.

### Risks

- `sourceValidationCliReport` generates a timestamp and intentionally remains inside the JSON operand; conditional expressions evaluate only the selected operand, matching the original branch.
- The compact form is limited to pure one-print branches. Applying it to commands with extra Markdown or persistence output would hide behavior and is deliberately blocked from this slice.
- Type generation and the build regenerated `next-env.d.ts`; the user's pre-existing local import was restored and remains excluded from this checkpoint.

## Candidate ledger

| Area | Candidate | Safety / verification | Expected delta | Result |
| --- | --- | --- | ---: | --- |
| Test/storage | Isolate CLI and strategy API tests from ignored local cache | Original red loops plus full suite | source 0; tests +16 | done |
| DB audit | Build shared comparison fields once in `compareLocalToDatabase` | DB and phase tests cover all comparison statuses; full suite/build green | -65 | done |
| Research DB | Merge duplicated backtest persistence transactions after row normalization | SQL/parameter review, rollback characterization, DB and full suites | source -41; tests +24 | done |
| Phase verify | Share local/full check list construction without changing check order or IDs | Exact local/full ID order, phase/full suites, real local report, independent contract review | source -23; tests +2 | done |
| Quant UI | Reuse one query serializer across dashboard, quant, and backtest links | Exact page/dashboard hrefs, helper edge characterization, full suite/build, independent order review | source -39; tests +9 | done |
| Test config | Replace manual environment restoration with Vitest `stubEnv` cleanup | Sentinel inherited env, focused/full suites, independent cleanup-timing reviews | tests -215 | done; CLI child env intentionally retained |
| Source test isolation | Neutralize inherited fetch retry/timeout overrides across adapter tests | Red/green hostile env, all source/full tests, production fallback assertion, independent hook review | tests +5; deterministic runtime | done |
| Market/recipe | Remove array copies and repeated snapshot regrouping | Exact output hash, measured benchmark, market/strategy/quant tests, independent ordering review | source 0; 3.65x measured speedup | done |
| Postgres pull | Push history into existing groups and reduce latest timestamp without spread | Exact multi-row history, public output hash, measured benchmark, DB/sync/full suites, independent edge review | source +5; tests +2; 4.11x public path | done |
| CLI | Merge data-audit/sync-status orchestration and duplicate target flags | Default/single/dual target characterizations, CLI/full suites, real local reports, independent contract review | source -15; tests +50 | done |
| Scanner orchestration | Share filters, caps, top/pool, dry-run, and filter/slice across two pages and two APIs | Full option/result equivalence, page/API/filter suites, full suite/build, independent four-call-site review | source -46; tests +36 | done |
| CLI formatting | Collapse five lazy JSON/CSV/Markdown dispatch branches and remove one-call strategy printer | CLI/formatter/full suites, exact scan bytes, conditional laziness proof, independent branch audit | source -40 | done |
| Source adapters | Share identical expected-record-array boundary parsing | Missing/non-array/non-object behavior, 12-value equivalence proof, source/full suites, independent 11-call-site review | source -38; tests +17 | done |
| Sources UI | Drive paired remote/local database and sync metric rows from ordered target descriptors | Exact 55-row order, asymmetric target values, page/full suites, live HTML probe, independent 44-row review | source -16; tests +72 | done |
| Repo hygiene | Remove unused `supportedLocales` and direct `@eslint/eslintrc` declaration | CodeGraph/reference proof, exact lock delta, clean install/tree, full suite/build, independent review | source -2; metadata -2; direct deps -1 | done |
| Snapshot hash | Serialize rows once before sort while preserving exact JSON array bytes and SHA | Fixed and randomized byte/SHA characterizations, DB/full suites, public and isolated benchmarks, independent proof | source 0; 2.88x public / 4.68x isolated | done |
| Quant report | Compute observed market age once per report rather than once per asset | Fixed report hash, exact season metrics, quant/full suites, synthetic large-state benchmark, independent equivalence review | source +2; tests +11; 9.68x measured speedup | done |
| API | Select source-health data once, then format once | JSON characterizations, source API/report tests, independent short-circuit review | source -8; tests +12 | done |
| Reports | Delete two pass-through asset-not-found CSV aliases | API filenames/body checks, CLI byte characterization, live HTTP, independent caller review | source -8; tests +8 | done |
| Audit performance | Count raw samples without serializing and hashing them | Exact audit hash, measured benchmark, DB/full tests, real local audit, independent 1:1 mapping review | source -2; 15.97x measured speedup | done |
| Vercel static config | Keep main verification but gate every Vercel-specific step to manual dispatch | Red/green static test plus parsed trigger/step conditions; no Vercel action | workflow +1; tests/docs +5 | done |
| Refresh routes | Share successful refresh response fields while preserving route-specific fields | Manual/cron exact shapes, key order, zero edge count, persistence sentinel, independent review | source -6; tests +37 | done |
| Asset history API | Delete/merge the dedicated public route | Would remove a tested route and change JSON/CSV/Markdown contracts; no smaller deletion preserves them | -130 to -170 | blocked: public behavior approval required |
| Benchmark CSV | Replace local escaping with shared formula-neutralizing `csvCell` | Would change exported bytes; missing formula-injection characterization | -3 | blocked: output behavior approval required |
| Checkpoint archive | Collapse 479 checkpoint files and phase tags | `phase verify` requires tag-to-document evidence; conflicts with preserving Git records | -35k to -43k docs lines | blocked: explicit history contract decision required |
| Backfill persistence | Reuse one client/migration preflight across many states | Partial-commit and mid-run failure semantics are uncharacterized; no safe smaller batching cut | major DB round-trip reduction | blocked pending characterization |
| Strategy statistics | Merge similar benchmark/family summaries | Different grouping, wording, and promotion gates can change strategy output | -10 to -20 | blocked: insufficient net benefit for semantic risk |

## Next cut

No unblocked high-return candidate remains from the final whole-repository audit. Run the final local database, phase verification, full regression, live-runtime, Git-history, and blocked-candidate audit before tagging completion.
