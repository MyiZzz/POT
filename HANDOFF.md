# POT — Session Handoff Document

- **Written at:** `2026-12-10 17:19 +11:00` (`2026-12-10T06:19:00Z`)
- **Workspace:** `/Users/myiz/POT`
- **Repository:** `https://github.com/MyiZzz/POT.git`
- **Branches & HEAD at handoff:** `codex/forbidden-rites-optimization` and `main` both at `856b8b0` (pushed to `origin/codex/forbidden-rites-optimization` and `origin/main`; clean working tree).

> **Staleness Notice for the Next Agent:** Every claim in this document was verified at the timestamp above, but repository state, branches, Google Drive contents, local Postgres rows, and calibration receipts may have changed since then. Always check `git status`, `git log -n 5`, local Docker status, and `data/calibration-receipts.jsonl` before acting.

---

## 1. Suggested Skills

Load these skills via the Skill tool when relevant to the next session:
- `gdrive` — For syncing Parquet datasets, reports, model artifacts, or Colab notebooks with the user's Google Drive (`MyDrive/pot-research/`). Discover the connected account name via `list_plugin_accounts` and pass `AGY_ACCOUNT=<account>` (never hardcode personal credentials).
- `diagnosing-bugs` — If debugging live Docker collector issues, `poe2scout` schema drift, or discrepancies during Method #28 live receipt calibration.
- `tdd` — When modifying or extending `src/lib/online/*` (e.g., calibrating `gold_fee_schedule.v1.json` or adding neural ensemble inference) and preserving `< 1e-6` golden-fixture parity.
- `code-review` — Before merging or releasing production UI/API changes.
- `generative_ui` — If the user requests updated interactive visual reports after live calibration rounds.

---

## 2. Project Goal & Mandatory Guardrails

- **Repo Guardrail (`/Users/myiz/POT/AGENTS.md`):** Manual-only PoE2 (`0.5.5 Forbidden Rites`) research console. Preserve existing `src/` strategy math, public CLI/API contracts, and local DB rows unless explicitly asked. Always verify edits with `npm run typecheck`, `npm run lint` (`--max-warnings=0`), and targeted Vitest + Pytest runs.
- **UI Layering (`eslint.config.mjs` & `tests/unit/repoGuardrails.test.ts`):** UI pages/components (`src/app/**/page.tsx`, `src/components/**`) must never import `fs`, `pg`, `src/lib/db/*`, `src/lib/sources/*`, `src/lib/strategies/*`, or `src/lib/prediction/*`. Never reference `POESESSID` or expose secrets via `NEXT_PUBLIC_*`.
- **Hard Market Constraints Enforced Across All Research & Online Code:**
  1. Strict 1H lag clock (`observe <= B_{t-1}`, `execute at B_{t+1}` + directional slippage + 3 execution branches: full / partial+orphan / zero).
  2. Receive-side asymmetric per-unit gold tax (`config/domain/gold_fee_schedule.v1.json`, `fee_side: "receive"`, `refund_on_cancel: false`).
  3. Consumption basket real purchasing power (`50% Divine + 30% Chaos + 20% Exalted`) to neutralize league Exalted inflation (`4.3x–76.2x`).
  4. No short selling; hard season resets (no state carry across leagues).

---

## 3. What Was Completed (Commits `7de90d5` → `856b8b0`)

All 6 offline ablation stages (covering all 28 requested quantitative methods across 5 historical softcore leagues + `Standard`, 8,008,958 1H rows, 661 Currency Exchange assets across all 17 `poe2scout` categories) and local TypeScript online production deployment are complete and verified (`npm run typecheck`, `npm run lint`, Vitest `142/142`, Pytest `20/20`).

### Primary Reference Artifacts (Do Not Re-Derive — Read Directly)
- **Master 28-Method Verdict Scorecard:** `docs/research/all_28_methods_master_scorecard.md`
- **Stage-by-Stage Reports:**
  - `docs/research/stage0_baseline_audit.md` (1H lag + gold tax referee audit of legacy baseline)
  - `docs/research/stage1_ablation_report.md` (basket reserve + `#17/#18/#19` gold scheduler + `#3`)
  - `docs/research/phase1_huber_fx_and_s1b_clean.md` (`#4` Huber FX network valuation + low-gold routing + `S1b_clean` baseline lock stripping unprofitable `rune_3to1`)
  - `docs/research/stage2_ablation_report.md` (`#5` slow pairs, `#6` XS reversion, `#8/#9/#10/#22–#24`)
  - `docs/research/stage3_ablation_report.md` (`#11` day-ahead, `#12/#27` LightGBM Walk-Forward, `#2` prob recipes weight sensitivity, `#7` second-order LP)
  - `docs/research/stage4_deep_ablation_report.md` (Colab Tesla T4 GPU `#13` GNN, `#14` Shared LSTM, `#15` PatchTST)
  - `docs/research/stage5_capstone_report.md` (`#20` CVaR-95% MILP vs `#18/#19` greedy, `#1` 3-subpaths, `#24` Rule #6 stress cap & EOS shrink, `#25` champion `0h–3h` latency decay)
  - `docs/research/stage6_optimized_report.md` (Colab Tesla T4 GPU 35-feature v2, 3-seed bagged LGBM v2 + Residual LSTM v2 + RevIN PatchTST v2 + Conformal `q10` + Tri-Ensemble + `#20` CVaR + `#24` Stress/EOS)
- **Catalog & Deployment Docs:**
  - `docs/research/poe2scout_currency_exchange_catalog.md`
  - `docs/research/route_a_online_deployment_and_calibration.md`
- **Interactive Visual Report (Previous Conversation Artifact):**
  - `/Users/myiz/.gemini/antigravity/brain/666d891b-af68-417c-a551-8feb4456865b/pot_quant_visual_report.html`

### Shared SSOT Configs & Model Artifacts
- `config/domain/`: `seasons.json`, `gold_fee_schedule.v1.json`, `recipes.v1.json`, `risk_limits.v1.json`, `currency_exchange_catalog.v1.json`, `event_lexicon.v1.json`
- `artifacts/models/stage6_lgbm_v2/` (current default production model: 35 causal features, 3-seed bagged JSON trees + conformal `q10` shift + 50 full-precision float64 golden fixtures verified `< 1e-6` in TypeScript)
- `artifacts/models/stage3_lgbm_v1/` (legacy v1 30-feature model preserved for comparison)

### Online Production Code & Local Collector
- **Online Inference Engine (`src/lib/online/`):**
  - `lgbmTree.ts` — Zero-dependency TS LightGBM JSON tree evaluator (supports v1 single-seed & v2 bagged + conformal `q10`).
  - `goldScheduler.ts` — Method `#16` receive-side gold fees, `#17–#19` free-gold hysteresis & greedy scheduler, and **`#20` pure-TS exact discrete CVaR-95% branch-and-bound optimizer (`scheduleBatchesCvar95`, `< 2ms`)**.
  - `huberFx.ts` — Method `#4` pure-TS Jacobi-PCG sparse Huber FX valuation & low-gold hub routing.
  - `hourlyAdvisor.ts` — 35-feature causal extractor + `#22` MAD guard + `#21/#24` rule-change freeze + `#24` Rule #6 stress cap & EOS taper + `stage6_lgbm_v2` + `#20` CVaR-95% default.
  - `calibrationLedger.ts` — Method `#28` append-only JSONL ledger (`data/calibration-receipts.jsonl`, gitignored) with empirical-Bayes gold multiplier shrinkage (`>= 5` receipts) & optional `#2` Reforging drop weight tracking.
  - `eventMonitor.ts` & `patchFetcher.ts` — Method `#21` NLP extractor + live Steam Public API PoE2 official news fetcher (`appid=2694490`, SHA-256 dedup, strict `firstKnownUtc`).
- **Additive HTTP APIs, UI & CLI:**
  - APIs: `GET /api/online/plan`, `GET/POST /api/online/calibration`, `GET/POST /api/online/events`, `POST /api/online/events/fetch`.
  - Web Console: `/online` (`src/app/online/page.tsx`, `src/components/OnlineAdvisorPanel.tsx`, linked as "Online ML" in `AppChrome.tsx`).
  - CLI (`src/cli/index.ts`): `online plan`, `calibration report|log|reforge`, `events fetch`.
- **Local Docker Hourly Bilateral Collector:** `scripts/local-hourly-collector.mjs`, `Dockerfile.local-collector`, `docker-compose.local.yml` (`profiles: ["collector"]`), scripts `npm run collector:local:up|down|logs`.

### Cloud Storage & Colab Notebooks (Google Drive `MyDrive/pot-research/`)
- Root Folder ID: `1Fa9RhfgDFkcs0Ao5BOAPNddD5CfLL0c7`
  - `data/parquet/` (`1Bo2ASJdBJRvWdeAqFLRW40rmSy4PpVFy`) — 6 league Parquet partitions + catalog + bilateral pairs snapshot (gitignored locally under `research/data/parquet/`).
  - `notebooks/` (`1cDPyBq3gTXe-HlAQJpXfPva312xG6tkT`) — `00` through `06` Colab notebooks (`06_stage6_optimized_ensemble_gpu.ipynb`: `11h4zu3tVoXPr90AwT90cypdKLvwepYuh`).
  - `reports/` (`1N7YGyWzRyXZ-T5vWT7wxKBWczFgXtsYB`) — `stage0` through `stage6` (`stage6`: `1KP7Meqcor6z0xfeY12p1AfX8-wd-rwgN`) + `all_28_methods_master_scorecard.md` (`1wEdUSyPzWi2IomxXvbOaRsUHKx0BQpnN`).
  - `models/` (`10fAa3NqR0ku6-pWMDVIHDz9iAuJVvdCq`) — `stage3_lgbm_v1` and `stage6_lgbm_v2`.

---

## 4. Open Next Steps (Prioritized for the Next Session)

1. **Primary Priority — Method #28 Live Small-Ticket Calibration Loop (Requires User In-Game Execution):**
   - User runs local Docker (`npm run collector:local:up`) and local web console (`npm run dev` → `http://localhost:3000/online`), executes 5–20 small real tickets (1–3 batches), and logs receipts via `/online` or `npm run cli -- calibration log`.
   - Once 5–20 receipts exist in `data/calibration-receipts.jsonl`:
     - Audit `goldCalibration.medianActualToEstimatedRatio` and update `config/domain/gold_fee_schedule.v1.json` (and switch `calibration_status` from `community_prior_uncalibrated`).
     - Audit `fillCalibration.orphanLegRate`, `meanSellTimeRatio`, and `empiricalQ10BreachRate` (target `<= 12%`) and tune `gammaCvar` / slippage assumptions if needed.
     - If the user logs Reforging Bench drops (`calibration reforge`), plug empirical drop weights into `research/pot_research/probabilistic_recipes.py` to finalize Go/No-Go on Method `#2`.
2. **Optional Model Upgrade — Export Stage 6 Neural Ensemble (`PatchTST v2` / `LSTM v2`) to Local TypeScript:**
   - Stage 6 Colab GPU showed `S6_patchtst_v2 + #20 CVaR + #24` reached `+950.9%` blind ROI (`+199.08 / 100k Gold`) and `S6_tri_ensemble` cut blind MaxDD to `0.5%` (vs local `S6_lgbm_v2` at `+902.3%` / `97.4%` WR / `1.1%` MaxDD).
   - If the user wants the full Tri-Ensemble online, add compact JSON/ONNX weight export for `ResidualSharedLSTMv2` / `RevINPatchTSTv2` in `stage6_optimized.py`, re-run Notebook 06 on Colab GPU, and add a pure-TS forward pass with 50 golden fixtures (`< 1e-5` parity).

---

## 5. Technical Gotchas & Environment Notes

- **Python Research Venv:** `/Users/myiz/POT/research/.venv/bin/python` (Python 3.12 with `polars`, `pyarrow`, `numpy`, `httpx`, `pytest`, `lightgbm`, `scikit-learn`, `scipy`, editable `pot_research`). PyTorch is intentionally NOT installed locally (GPU training runs on Google Colab Tesla T4).
- **`poe2scout` Upstream Constraint:** `GET /poe2/Leagues/{league}/Currencies/Pairs/{c1}/{c2}/History` returns empty `History: []` across all leagues upstream; longitudinal bilateral pair history depends on running `npm run collector:local:up`.
- **`poe2scout` `RelativePrice` Direction Trap (Solved):** Never divide naive `c1_relative_price_ex / c2_relative_price_ex` (squares edge mispricing). Always prefer `toVolumeTraded / fromVolumeTraded` when present, or use the exact Exalted-anchor formula implemented in both `research/pot_research/huber_fx.py` and `src/lib/online/huberFx.ts`.
- **Golden Fixture Precision (Solved):** Always export float64 values unrounded in `golden_fixtures.json` — rounding inputs to 8 decimals can flip LightGBM `<=` split thresholds.
- **Google Drive API Rate Limits:** Batch uploads must pace requests (`~1.5s` delay + exponential backoff) as implemented in `research/scripts/sync_to_gdrive.py`.
- **Local Docker Daemon:** Was not running during the last session; remind the user to start Docker Desktop / OrbStack before running `npm run collector:local:up`.
