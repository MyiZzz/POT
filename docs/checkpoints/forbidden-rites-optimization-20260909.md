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
