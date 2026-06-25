# Phase 2 Strategy API Format Validation Gate

- checkpoint name: phase-2-strategy-api-format-validation-gate
- phase: Phase 2 - Short-Term Arbitrage Engine
- objective: Make strategy report APIs fail fast on unsupported export formats instead of silently returning JSON.
- commit hash: a9cf5c7
- git tag: phase-2-strategy-api-format-validation-gate

## Completed Work

- Added a shared strategy API format parser for `json`, `markdown`, `md`, and `csv`.
- Returned `400 unknown_format` for unsupported strategy API `format` values.
- Applied the validation to:
  - `/api/strategies`
  - `/api/strategies/[id]`
  - `/api/strategies/benchmark`
- Rejected invalid benchmark formats before loading market data.
- Added regression coverage for `format=yaml` across all three strategy API surfaces.

## Changed Files

- `src/app/api/strategies/format.ts`
- `src/app/api/strategies/route.ts`
- `src/app/api/strategies/[id]/route.ts`
- `src/app/api/strategies/benchmark/route.ts`
- `tests/unit/strategies.test.ts`

## Database Migrations

- None.

## Commands Run

```bash
npm.cmd test -- tests/unit/strategies.test.ts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
```

## Verification Result

- Focused strategy tests: 38 passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 480 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan on changed diff and new helper: no matches.

## Strategy Test Result

- `rejects unknown strategy API formats` verifies `/api/strategies`, `/api/strategies/[id]`, and `/api/strategies/benchmark` all return status 400 for `format=yaml` with a supported-format error body.

## UI/Browser Verification

- Not applicable; API contract only.

## Known Risks

- Clients accidentally relying on unknown `format` values falling back to JSON must switch to an explicit supported format.
- Vercel deployment configuration remains intentionally deferred until the local goal work is complete.

## Next Checkpoint

- Continue local Phase 1/2 hardening from explorer findings; keep deployment fixes for the later Vercel phase.
