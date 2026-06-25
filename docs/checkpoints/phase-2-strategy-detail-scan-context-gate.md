# Phase 2 Strategy Detail Scan Context Gate

- checkpoint name: phase-2-strategy-detail-scan-context-gate
- phase: Phase 2 - Short-Term Arbitrage Engine
- objective: Keep strategy source evidence and exported strategy IDs traceable across scanner reports, detail API responses, and detail links.
- commit hash: 8bc58831189446217c40f65252e73e89a9ae1f9c
- git tag: phase-2-strategy-detail-scan-context-gate

## Completed Work

- Added `category` to Markdown strategy source-reference tables.
- Surfaced source-reference category labels in the strategy detail UI source evidence line.
- Reused scanner filters, graph caps, `top`, and `pool` parameters in the strategy detail API.
- Preserved scanner query context when opening strategy detail links from the scanner table.
- Allowed `/strategies/[id]` to resolve scanner-context detail links against the same filtered scan.
- Added regression coverage for an ID exported from a wider scanner list resolving through the matching detail API request.

## Changed Files

- `src/app/api/strategies/[id]/route.ts`
- `src/app/strategies/[id]/page.tsx`
- `src/components/StrategyDetail.tsx`
- `src/components/StrategyTable.tsx`
- `src/lib/reports/markdown.ts`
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

- Focused strategy tests: 37 passed.
- Typecheck: passed.
- Lint: passed with zero warnings.
- Full test suite: 37 files passed, 478 tests passed.
- Production build: passed.
- Diff whitespace check: passed.
- Sensitive-pattern scan on changed diff: no matches.

## Strategy Test Result

- `resolves scanner-exported strategy ids with matching detail scan params` verifies a `top=80&family=all` exported strategy ID appears in JSON, Markdown, and CSV scanner outputs, then resolves through `/api/strategies/[id]` with the same scan parameters.

## UI/Browser Verification

- Next.js production build compiled the detail page and scanner table link changes.
- Browser screenshot verification was not run for this checkpoint.

## Known Risks

- Vercel deployment configuration remains intentionally deferred until the local goal work is complete.
- The detail page only re-runs scanner-context lookup when query parameters other than `lang` are present; plain detail URLs keep using dashboard data.
- CLI invalid `--format` still silently falls back to Markdown; tracked as the next local Phase 1 automation hardening item.

## Next Checkpoint

- Add early CLI validation for invalid `--format` values so local automation fails before expensive verifier work.
