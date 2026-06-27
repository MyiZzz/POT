# POT Local Agent Rules
## 1. Mission
- Execute `goal.md`: Complete Medium Ponytail Refactor.
- Active repo: `/Users/myiz/POT`.
- Source order: `goal.md`, this file, existing code/tests/checkpoints.
- This is refactor-and-maintenance work, not feature development.
- Preserve current verified CLI, API, UI, database, quant, strategy, and backtest behavior.
- Do not add product features, strategy families, data sources, pages, Vercel deploy work, or Cloud Postgres/Neon setup unless the user explicitly asks.
- Push verified refactor checkpoints to GitHub `origin`.
- Do not stop after one checkpoint; checkpoints are progress markers, not completion.

## 2. Local Runtime
- Default database runtime: OrbStack / Docker Compose.
- Service: `pot-postgres`.
- URL: `POT_LOCAL_DATABASE_URL=postgresql://pot:pot_local_dev@127.0.0.1:55432/pot`.
- If OrbStack or Docker is unavailable, stop and report the blocker.

Baseline setup/checks:
```bash
npm ci
npm run db:local:up
npm run db:local:ps
npm run cli -- db status --local
npm run cli -- data audit --local --format markdown
```

## 3. Exploration
Start with:

```bash
git status --short --branch
codegraph status
```

- If `.codegraph/` exists, use CodeGraph before broad grep.
- Use `codegraph explore "<area or question>"` for architecture questions.
- Use `codegraph node <symbol-or-file>` for source plus callers/callees.
- Use `rg` for docs, tests, config, and literal strings.
- Trace callers before changing shared functions.
- Prove deletion candidates are unused with CodeGraph, `rg`, typecheck, lint, or tests.

## 4. Refactor Boundaries
- Medium intensity only.
- Audit the whole codebase; edit conservatively inside each subsystem.
- Allowed: delete dead code, merge duplicate helpers, simplify over-broad config, reduce large-module complexity, improve obvious/measured hot paths, harden trust-boundary errors.
- Not allowed without user approval: schema redesign, route renames, command renames, DB data deletion, new frameworks, major dependencies, or broad directory reshuffles.
- Do not change public CLI/API behavior unless the change is explicitly tested and requested.
- Do not disguise behavior changes as cleanup.

## 5. Planning
- For each slice, write a short plan before editing.
- Tie work to `goal.md` Slice Plan and Done When.
- Complete every required audit lane in `goal.md`.
- For each lane, either ship a verified simplification or document why no change is safer.
- Prefer one vertical refactor slice over broad churn.
- Do not do all cleanup in one commit.
- If something goes sideways, stop and re-plan.

## 6. TDD / Characterization
Use TDD or characterization tests for every non-trivial refactor:

1. identify behavior to preserve,
2. add or update one focused test if coverage is weak,
3. run the narrow test and confirm the expected failure or baseline,
4. make the smallest cleanup,
5. rerun the narrow test,
6. run relevant broader checks.

- Test the boundary that matters: CLI output, API response, DB state, strategy math, reports, or rendered page behavior.
- Pure documentation edits do not need tests.

## 7. Ponytail Rules
- Prefer existing helpers and project patterns.
- Prefer standard library, platform features, and installed dependencies.
- Keep changes surgical.
- Delete before adding.
- Do not add abstractions for single callers.
- Do not refactor adjacent code just because it is nearby.
- Shortest robust diff wins.
- Preserve manual-only boundaries: no trading automation, game clicks, game input, game memory reads, or private credential collection.
- Mask secrets and connection strings in output.

## 8. Multi-Agent Work
Use agents only with clear audit lanes:

- data/DB/ingestion,
- strategy/quant/backtest,
- UI/API/reporting,
- test/CI/documentation.

- Agents may inspect and propose scoped changes in parallel.
- The main agent owns edits, integration, conflict resolution, final verification, and user-facing summary.
- Avoid two agents editing the same subsystem at once.
- If overlap is unavoidable, stop and coordinate first.

## 9. Verification
Before refactoring, record baseline:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Common narrow checks:
```bash
npm test -- tests/unit/db.test.ts
npm test -- tests/unit/strategies.test.ts
npm test -- tests/unit/quantSignals.test.ts
npm test -- tests/unit/cli.test.ts
```

For DB/ingestion changes:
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

- If a check cannot run, report exactly why and what remains unverified.

## 10. Failure Handling
- Do not skip failing checks.
- Find the root cause.
- Fix the shared source when callers share one path.
- If a cleanup causes test instability, revert or narrow it.
- Do not hide flakiness by rerunning until green.

## 11. GitHub Checkpoints
- Inspect status before edits: `git status --short --branch`.
- Do not overwrite unrelated user changes.
- Do not run destructive git commands unless explicitly asked.
- Use stage-sized checkpoints: focused commit after a verified refactor slice.
- Push verified commits to `origin`.
- Do not commit or push broken, unverified, unrelated, or mixed-scope work.
- For meaningful milestones, add/update `docs/checkpoints/` and tag only final or phase-level milestones.
- Do not claim final completion until the full `goal.md` audit matrix is documented and verified.
- Keep `.codegraph/`, `.env*`, `node_modules/`, `.next/`, local `data/*.json`, screenshots, and DB artifacts out of commits.

## 12. Handoff And Stop Rules
- Report what changed, files touched, verification commands, failures/unrun checks, local blockers, and production follow-up.
- Do not claim production readiness unless production was verified.
- Stop and ask if a refactor would alter strategy math/backtest semantics without tests, require schema redesign, delete local data, add dependencies, rename routes/commands, or expand beyond `goal.md`.
- When in doubt, preserve behavior and cut less.
