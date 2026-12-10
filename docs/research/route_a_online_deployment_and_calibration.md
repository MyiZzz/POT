# Route A — Local Docker Online Inference & Method #28 Live Calibration Runbook

This runbook documents the production-ready Route A pipeline wired into `POT` after Stage 3:
- **Zero-dependency TypeScript LightGBM JSON tree evaluator** (`src/lib/online/lgbmTree.ts`) verified to `< 1e-6` parity against Python across all 50 golden fixtures in `artifacts/models/stage3_lgbm_v1/golden_fixtures.json`.
- **Method #4 Huber FX Valuation & Low-Gold Hub Routing** (`src/lib/online/huberFx.ts`).
- **Method #16–#19 Receive-Side Gold Fee + Hysteresis Regime + Greedy Batch Scheduler** (`src/lib/online/goldScheduler.ts`).
- **Method #22 MAD Black-Swan Guard + Hourly Advisor** (`src/lib/online/hourlyAdvisor.ts`).
- **Method #28 Small-Ticket Live Receipt & Reforging Drop Calibration Ledger** (`src/lib/online/calibrationLedger.ts`).

---

## 1. Start Local Docker Postgres & Hourly Bilateral Collector

Ensure Docker Desktop / OrbStack is running locally, then run:

```bash
# Start local Postgres + hourly poe2scout 17-category + bilateral pairs collector
npm run collector:local:up

# Watch collector logs (refreshes every hour into local Postgres + data/market-state.json)
npm run collector:local:logs
```

> Why local hourly collection matters: `poe2scout`'s historical `Currencies/Pairs/.../History` endpoint returns empty arrays upstream, so accumulating real hourly `SnapshotPairs` locally unlocks longitudinal Method #4 FX network tracking and spreads.

---

## 2. Generate Your Hourly Manual Execution Plan

### Via CLI (recommended for hourly checks)
```bash
# Strict tail-gate mode (Stage 3 blind-test champion: 93% win rate, 1.0% MaxDD on Forbidden Rites)
npm run cli -- online plan --capital-ex 1000 --gold 150000 --mode strict_tail_gate --format markdown

# Refresh live poe2scout data first, then compute JSON plan
npm run cli -- online plan --refresh --capital-ex 1000 --gold 150000 --mode strict_tail_gate --format json
```

### Via Local HTTP API (`npm run dev`)
- `GET http://localhost:3000/api/online/plan?capitalEx=1000&goldBalance=150000&mode=strict_tail_gate&format=json`
- `GET http://localhost:3000/api/online/plan?capitalEx=1000&goldBalance=150000&mode=strict_tail_gate&format=markdown`

### Mandatory Operational Rules (Anti-Lookahead & Inflation Protection)
1. **Idle Capital Basket:** Keep idle capital in the consumption basket (`~50% Divine + 30% Chaos + 20% Exalted`), NOT idle Exalted cash.
2. **Receive-Side Gold Settlement:** Always settle high-value recipe outputs in the lowest-gold currency recommended (`divine` or `chaos`), avoiding the Exalted bulk-receive gold trap.
3. **Never Chase MAD-Flagged Recipes:** Any recipe marked `method_22_mad_anomaly_guard` is blocked automatically.

---

## 3. Method #28 Small-Ticket Live Calibration SOP (First 5–20 Real Tickets)

Before scaling up batch sizes, execute **5–20 small real tickets** (1–3 batches each) in-game and record actual receipts into the local append-only ledger (`data/calibration-receipts.jsonl`, gitignored):

### Log a Completed Manual Recipe Trade
```bash
npm run cli -- calibration log \
  --recipe delirium:despair-to-fear \
  --settlement divine \
  --est-gold 1480 \
  --actual-gold 1620 \
  --ordered-qty 9 \
  --filled-qty 9 \
  --est-sell-min 60 \
  --actual-sell-min 35 \
  --est-roi 0.24 \
  --pred-q10 0.04 \
  --actual-roi 0.21 \
  --note "small-ticket-1"
```

### Log Method #2 Reforging Bench Drops (Optional — Calibrates GGG Hidden Weights)
```bash
npm run cli -- calibration reforge \
  --pool essences_regular_3to1 \
  --input essence-of-the-body \
  --output essence-of-haste \
  --batches 1
```

### View Calibration Summary & Auto-Applied Gold Multiplier
```bash
npm run cli -- calibration report --format markdown
# Or HTTP API: GET /api/online/calibration?format=markdown
```

- Once **5+ receipts** are logged (`readiness: preliminary`), `online plan` automatically applies the empirical-Bayes shrunk `recommendedGoldMultiplier` to Method `#16` gold fee estimates.
- Once **20+ receipts** are logged (`readiness: calibrated`), review `empiricalQ10BreachRate` (target `<= 12%`) and `orphanLegRate` before raising batch caps.
