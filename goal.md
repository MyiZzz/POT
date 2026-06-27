# POT Goal: Complete Medium Ponytail Refactor

## 0. Active Objective

This goal supersedes the previous local-first MVP completion goal.

POT is now treated as locally complete enough for a complete medium-intensity Ponytail refactor. The objective is to slim, simplify, and harden the whole codebase while preserving verified behavior.

This is a refactor-and-maintenance goal, not a product expansion goal.

Do not stop after one checkpoint. A checkpoint is only a progress marker. This goal is complete only after every required audit lane has been inspected, simplified where worthwhile, verified, documented, and pushed.

## 1. Scope

Primary scope:

- audit every major subsystem for unused code, duplication, speculative abstractions, over-broad config, and avoidable complexity,
- remove or simplify what can be safely simplified,
- document no-op decisions when a lane is already lean enough or risk outweighs the benefit,
- improve obvious or measured hot paths,
- improve error handling at trust boundaries,
- improve test reliability where flakiness or shared state exists,
- keep existing CLI, API, UI, database, quant, strategy, and backtest behavior intact.

Secondary scope:

- update checkpoint docs when a refactor slice completes,
- keep `agents.md` aligned if this goal changes the working rules,
- keep CodeGraph current after meaningful source changes.

Out of scope:

- new strategy families,
- new data sources,
- new pages,
- Vercel production deployment,
- Vercel secrets,
- Cloud Postgres / Neon setup,
- public hourly ingestion,
- broad architecture rewrites,
- visual redesign,
- dependency churn unless needed to remove risk or dead weight.

## 2. Refactor Intensity

Use medium intensity.

Medium intensity means complete coverage of the codebase, but conservative edits inside each subsystem. Audit everything; only change what has a clear simplification path.

Allowed:

- deleting dead files, functions, types, branches, and tests that no longer serve behavior,
- merging duplicate helpers when callers already share semantics,
- extracting a small helper only when it removes real duplication or makes a large branch safer,
- simplifying CLI/report/database code without changing public behavior,
- tightening validation or error messages at trust boundaries,
- replacing local custom code with platform, standard library, or existing project helpers.

Not allowed without explicit user approval:

- large directory reshuffles,
- route renames,
- command renames,
- schema redesign,
- DB data deletion,
- new frameworks,
- new major dependencies,
- behavior-changing cleanup disguised as refactor.

## 3. Baseline Preservation

Before refactoring, record the current baseline:

```bash
git status --short --branch
codegraph status
npm run db:local:ps
npm run cli -- db status --local
npm run cli -- data audit --local --format markdown
npm run typecheck
npm run lint
npm test
npm run build
```

If a baseline check fails, diagnose it before refactoring. Do not start cleanup on top of an unexplained failure.

The expected local database target remains OrbStack Postgres:

```text
POT_LOCAL_DATABASE_URL=postgresql://pot:pot_local_dev@127.0.0.1:55432/pot
```

## 4. Working Method

Use CodeGraph first when locating code:

```bash
codegraph explore "<area or question>"
codegraph node <symbol-or-file>
```

Use `rg` for literal search and verification across docs, tests, and config.

Use TDD or characterization tests for non-trivial refactor slices:

1. identify behavior to preserve,
2. add or update one focused test if existing coverage is weak,
3. make the smallest cleanup,
4. run the narrow test,
5. run relevant broader checks.

For pure deletion, prove the deleted code is unused through CodeGraph, `rg`, TypeScript, lint, or tests.

## 5. Slice Plan

Work in small verified slices until the full audit matrix is complete.

Required audit lanes:

1. Baseline and large-module map.
2. CLI command parsing, repeated validation, and report assembly.
3. DB, migrations, audit, sync, status, and ingestion code paths.
4. Report generation, CSV/Markdown helpers, and export formatting.
5. Strategy, graph, benchmark, ranking, and playbook helpers.
6. Quant, signal, backtest, and persisted run helpers.
7. UI components, App Router pages, and API route duplication.
8. Storage, source adapters, market browser, and asset research helpers.
9. Tests, fixtures, checkpoint docs, config, and scripts.
10. Final full verification, final checkpoint, tag if appropriate, and push verified work.

Do not do all slices in one commit.

Do not declare completion until all ten lanes have either:

- a verified simplification commit, or
- a documented no-op rationale in the final checkpoint.

## 6. Multi-Agent Use

Use multi-agent development for independent audit lanes. Prefer parallel audit first, then sequential edits:

- data/DB/ingestion,
- strategy/quant/backtest,
- UI/API/reporting,
- test/CI/documentation.

Agents may inspect and propose changes in parallel. The main agent owns edits, merge order, conflict resolution, final verification, and the final audit matrix.

Do not let two agents edit the same subsystem at the same time.

## 7. Verification Requirements

Each slice must run the smallest meaningful verification.

Common narrow checks:

```bash
npm test -- tests/unit/db.test.ts
npm test -- tests/unit/strategies.test.ts
npm test -- tests/unit/quantSignals.test.ts
npm test -- tests/unit/cli.test.ts
```

For DB or ingestion changes:

```bash
npm run cli -- db status --local
npm run cli -- data audit --local --format markdown
npm run cli -- sync status --local --format markdown
```

Before declaring the refactor complete:

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run cli -- phase verify --local-only --include-unit-tests --format markdown
```

If a check cannot run, state exactly why and what remains unverified.

## 8. GitHub Checkpoints

This refactor must be pushed to GitHub after verified checkpoints. Multiple checkpoints are expected.

Rules:

- inspect `git status --short --branch` before staging,
- do not mix unrelated slices,
- do not commit unverified work,
- do not include `.env*`, `.codegraph/`, `node_modules/`, `.next/`, local data JSON, screenshots, or DB artifacts,
- use focused commit messages,
- push verified commits to `origin`,
- add a checkpoint doc under `docs/checkpoints/` for meaningful refactor milestones,
- tag only phase-level or final refactor milestones.
- do not treat an intermediate checkpoint as final completion.

Suggested checkpoint name:

```text
phase-4-ponytail-refactor-20260628
```

## 9. Done When

This goal is done when:

- baseline behavior is preserved,
- full verification passes,
- all ten audit lanes in the Slice Plan are completed,
- each lane has either simplification commits or a documented no-op rationale,
- meaningful dead code and duplication have been removed where safe,
- large-module complexity is reduced where practical without broad rewrites,
- no new product features were added,
- local OrbStack workflows still pass,
- final checkpoint documentation records the full audit matrix,
- verified commits are pushed to GitHub `origin`,
- remaining risks and production follow-ups are documented.

Success should feel like less code, fewer branches, clearer ownership, and the same product behavior.

## 10. Stop Rules

Stop and ask before continuing if:

- a change would alter strategy math or backtest semantics without a clear test,
- a cleanup requires schema redesign,
- local data would be destructively overwritten,
- a dependency upgrade becomes necessary,
- a route or CLI command would need to change,
- production deployment becomes part of the work,
- a failing baseline check cannot be explained,
- the refactor starts expanding scope instead of reducing it.

When in doubt, preserve behavior and cut less.
