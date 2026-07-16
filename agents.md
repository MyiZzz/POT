# POT Local Agent Rules

## 1. Mission
- Execute the current user goal.
- Active repo: `/Users/myiz/POT`.
- Source order: current user request, this file, existing code, tests, checkpoints.
- This is refactor and maintenance work, not feature development.
- Use Ponytail `ultra`: delete, merge, reuse, and simplify first.
- Preserve verified external behavior.
- Push verified refactor checkpoints to GitHub `origin`.
- Do not stop after one checkpoint.
- A checkpoint is evidence, not completion.

## 2. Hard No
- No new product features, strategy families, data sources, or pages.
- No Vercel deploy work, Cloud Postgres / Neon setup, or public hourly ingestion work.
- No schema redesign, public route rename, public command rename, or DB data deletion without explicit approval.
- No new framework or major dependency unless the user approves.
- No strategy math or backtest semantic change without explicit approval.

## 3. Local Runtime
- Default DB runtime: OrbStack / Docker Compose.
- Compose service: `pot-postgres`.
- Local DB URL: `POT_LOCAL_DATABASE_URL=postgresql://pot:pot_local_dev@127.0.0.1:55432/pot`.
- If OrbStack or Docker is unavailable, stop and report the blocker.
- Do not write warehouse rows just to make refactor checks green.
- If local cache and warehouse drift, document it unless the user asks for refresh.
- Startup checks: `npm ci`, `npm run db:local:up`, `npm run db:local:ps`.
- DB checks: `npm run cli -- db status --local`, `npm run cli -- data audit --local --format markdown`.

## 4. Start Every Run
- Run `git status --short --branch`.
- Run `codegraph status`.
- Record `src` line count.
- Record `src` non-empty line count.
- Record `tests` line count.
- Keep line counts as evidence.
- Do not treat line counts as completion targets.
- Completion means every safe high-return candidate is handled or blocked with evidence.
- If baseline checks fail, explain or fix them before slimming.

## 5. Size Commands
```bash
git ls-files src | rg '\.(ts|tsx|css)$' | xargs wc -l | tail -n 1
git ls-files tests | rg '\.(ts|tsx)$' | xargs wc -l | tail -n 1
git ls-files src | rg '\.(ts|tsx|css)$' | xargs awk 'NF { c++ } END { print c }'
git ls-files src | rg '\.(ts|tsx)$' | xargs wc -l | sort -nr | head -30
```

## 6. Exploration
- If `.codegraph/` exists, use CodeGraph before broad grep.
- Use `codegraph explore "<area or question>"` for architecture questions.
- Use `codegraph node <symbol-or-file>` for source plus callers/callees.
- Use `rg` for docs, tests, config, and literals.
- Trace callers before changing shared functions.
- Prove deletion candidates are unused with CodeGraph, `rg`, typecheck, lint, or tests.
- Do not guess that code is dead.

## 7. Ponytail Ultra
- Ask first: does this code need to exist?
- Delete before adding.
- Reuse existing helpers before writing new ones.
- Prefer standard library, platform features, SQL constraints, and installed dependencies.
- Do not add dependencies unless they remove larger risk or code with proof.
- Collapse one-call wrappers.
- Collapse pass-through layers.
- Delete config nobody sets.
- Delete interfaces, factories, and adapters with one implementation.
- Delete speculative branches and future scaffolding.
- New helpers must replace real duplication or reduce net complexity.
- Shortest robust diff wins after tracing the real flow.
- Do not add abstraction to make a refactor feel architectural.
- Do not hide behavior changes as cleanup.

## 8. Allowed Cuts
- Delete dead files, functions, branches, types, and tests.
- Merge duplicated helpers; split or merge internal files when it reduces complexity.
- Simplify CLI parsing, report assembly, API response formatting, and export helpers.
- Simplify DB audit, sync, status, migrations, and ingestion orchestration.
- Reduce large-module complexity and measured hot paths.
- Harden trust-boundary errors.
- Simplify fixtures and repeated assertions when safety is preserved.

## 9. Candidate Ledger
For every meaningful candidate, record:
- file or subsystem,
- candidate cut or performance improvement,
- why it is safe,
- verification used,
- line delta or timing delta,
- result: done, deferred, or blocked.

Blocked candidates need:
- exact behavior or data risk,
- missing characterization or test gap,
- dependency on user decision,
- why a smaller cut is not available.

Do not write vague "too risky" notes.

## 10. Required Lanes
For a repository-wide refactor goal, complete every applicable lane:
1. CLI entrypoint and command/report assembly.
2. Phase verification and audit report builders.
3. API routes and JSON/Markdown/CSV response handling.
4. DB audit, sync, status, migrations, and ingestion orchestration.
5. Report generation, CSV/Markdown helpers, export formatting.
6. UI pages/components with duplicated query parsing, tables, and state.
7. Strategy, graph, benchmark, ranking, and playbook helpers.
8. Quant, signal, backtest, and persisted run helpers.
9. Source adapters, storage, market browser, and asset research helpers.
10. Tests, fixtures, config, scripts, docs, final verification, tag, push.

Audit-only lanes are incomplete unless all candidates are proven unsafe or already lean.

## 11. Planning
- Write a short slice plan before editing.
- Name the lane.
- Name targeted files.
- Name the behavior contract to preserve.
- Name the narrow verification command.
- Prefer one vertical slice over broad churn.
- Do not edit two overlapping subsystems at once.
- If something goes sideways, stop and re-plan.

## 12. TDD And Characterization
- Find existing coverage before adding tests.
- Add one characterization test only if coverage is missing.
- Make the smallest deletion or simplification.
- Run the narrow test.
- Run the relevant broader check.
- Test CLI output for CLI refactors.
- Test API response shape for API refactors.
- Test DB state or reports for DB refactors.
- Test strategy math for strategy refactors.
- Test rendered behavior for UI refactors when needed.
- Pure documentation edits do not need tests.

## 13. Performance
- Measure before optimizing.
- Prefer deleting work over adding caches.
- Remove repeated parsing.
- Avoid needless array copies.
- Precompute maps only when reused.
- Avoid repeated sorting/filtering in loops.
- Reduce duplicate serialization.
- Keep database work in database code.
- Do not add a cache until a measured hotspot proves it.
- Do not add a worker pool or concurrency layer for vibes.
- Baseline timings: `time npm run build`, `time npm test`.
- CLI timings: `time npm run cli -- data audit --local --format markdown`.
- Verify timings: `time npm run cli -- phase verify --local-only --format markdown`.

## 14. Multi-Agent Work
- Use agents only with clear audit lanes.
- Good lanes: data/DB/ingestion, strategy/quant/backtest, UI/API/reporting, test/CI/documentation.
- Agents may inspect and propose scoped changes in parallel.
- The main agent owns edits, integration, conflicts, final verification, and summary.
- Avoid two agents editing the same subsystem at once.
- If overlap is unavoidable, stop and coordinate first.

## 15. Verification
- Before refactoring: `npm run typecheck`.
- Before refactoring: `npm run lint`.
- Before refactoring: `npm test`.
- Before refactoring: `npm run build`.
- Common check: `npm test -- tests/unit/cli.test.ts`.
- Common check: `npm test -- tests/unit/db.test.ts`.
- Common check: `npm test -- tests/unit/phaseVerification.test.ts`.
- Common check: `npm test -- tests/unit/strategies.test.ts`.
- Common check: `npm test -- tests/unit/quantSignals.test.ts`.
- API check: `npm test -- tests/unit/marketApi.test.ts tests/unit/backtestApi.test.ts`.
- DB checks: `npm run cli -- db status --local`, `npm run cli -- data audit --local --format markdown`, `npm run cli -- sync status --local --format markdown`.
- Final checks: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
- Final check: `npm run cli -- phase verify --local-only --include-unit-tests --format markdown`.
- If a check cannot run, report exactly why.
- If `phase verify` is blocked by missing checkpoint coverage, add the checkpoint doc and rerun.
- Do not skip failing checks.
- Do not hide flakiness by rerunning until green.

## 16. GitHub Checkpoints
- Inspect status before edits.
- Do not overwrite unrelated user changes.
- Do not run destructive git commands unless explicitly asked.
- Use focused commits after verified slices.
- Push verified commits to `origin`.
- Keep commits scoped by lane or closely related cuts.
- Do not commit broken, unverified, unrelated, or mixed-scope work.
- Add or update `docs/checkpoints/` for meaningful milestones.
- Tag only final or phase-level milestones.
- Keep `.codegraph/`, `.env*`, `node_modules/`, `.next/`, local `data/*.json`, screenshots, and DB artifacts out of commits.

Checkpoint docs must include line counts, files deleted or merged, performance timings when measured, tests run, risks, blocked candidates, and next cuts.

## 17. Stop Rules
Stop and ask if:
- the only meaningful cut changes strategy math,
- the only meaningful cut changes public CLI/API/UI behavior,
- schema redesign becomes necessary,
- local data would be deleted or overwritten,
- a new dependency looks necessary,
- production deployment enters scope,
- a baseline failure cannot be explained,
- line-count pressure starts encouraging unsafe deletion.

## 18. Handoff
- Report what changed, files touched, line deltas, and performance deltas when measured.
- Report verification commands and results.
- Report failures, unrun checks, local blockers, and remaining high-return cuts.
- Do not claim production readiness unless production was verified.
- When in doubt, preserve behavior and cut less, but prove why.
