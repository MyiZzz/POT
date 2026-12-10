# POT — Complete Project & Session Handoff Document

- **Written at:** `2026-12-10 17:32 +11:00` (`2026-12-10T06:32:00Z`)
- **Workspace:** `/Users/myiz/POT`
- **Repository:** `https://github.com/MyiZzz/POT.git`
- **Branches at handoff:** `codex/forbidden-rites-optimization` and `main` (pushed in sync to `origin`)
- **CodeGraph Index:** Rebuilt cleanly (`228` files, `5,793` nodes, `16,805` edges, `31` routes, `.codegraph/codegraph.db`, gitignored)

> **Staleness Notice for the Next Agent:** Every claim below was verified at the timestamp above, but branches, remote commits, Google Drive files, local Postgres tables, CodeGraph index, and live calibration receipts may have moved on. Verify current state (`git status`, `git log -n 5`, `codegraph status`, Docker status, and `data/calibration-receipts.jsonl`) before taking action.

---

## 1. Suggested Skills

Load these skills via the Skill tool when continuing work in a fresh session:
- `gdrive` — Syncing Parquet datasets, reports, model artifacts, or Colab notebooks with Google Drive (`MyDrive/pot-research/`). Resolve the connected Drive account dynamically via `list_plugin_accounts` and pass `AGY_ACCOUNT=<account>` (never hardcode personal email addresses or tokens).
- `diagnosing-bugs` — Debugging local Docker collector issues, `poe2scout` schema drift, or discrepancies observed during Method `#28` live receipt calibration.
- `tdd` — Extending `src/lib/online/*` (e.g., recalibrating gold fees or exporting neural weights) while preserving `< 1e-6` Python↔TypeScript golden-fixture parity.
- `code-review` — Auditing changes against `AGENTS.md` and ESLint architectural boundaries before pushing.
- `generative_ui` — Updating interactive HTML visual dashboards after live calibration milestones.

---

## 2. Project Identity, Stack & Mandatory Guardrails

### 2.1 Mission
**POT (`poe2-arb-mvp`)** is a **manual-only** Path of Exile 2 (`0.5.5 Forbidden Rites`) market research, quantitative backtesting, and hourly arbitrage decision console. It performs **zero** automated game input, clicking, order placement, or private session scraping.

### 2.2 Technology Stack
- **Web / Online Runtime:** Next.js (App Router), React, TypeScript (strict), Tailwind/OKLCH CSS (`src/app/globals.css`), Node.js `pg` (PostgreSQL), `@vercel/blob`, `tsx` CLI runner, Vitest (`tests/unit/`).
- **Offline Quantitative Research (`research/`):** Python `3.12.16` virtual environment (`/Users/myiz/POT/research/.venv/bin/python`) with `polars`, `pyarrow`, `numpy`, `scipy` (HiGHS MILP + sparse linear algebra), `scikit-learn`, `lightgbm`, `httpx`, `pytest`.
- **Cloud Heavy Training:** Google Colab (Tesla T4 GPU, PyTorch CUDA) reading 8M-row Parquet warehouse from Google Drive (`MyDrive/pot-research/data/parquet/`).
- **Local Infrastructure:** `docker-compose.local.yml` (local Postgres 16 + optional `collector` profile running hourly 17-category bilateral pair ingestion).

### 2.3 Hard Engineering Guardrails (Executable in `eslint.config.mjs` & `tests/unit/repoGuardrails.test.ts`)
1. **`AGENTS.md` Contract:** Preserve existing `src/lib/strategies/*` math, public CLI/API contracts, and local DB rows unless explicitly asked. Always verify edits with `npm run typecheck`, `npm run lint` (`--max-warnings=0`), and targeted Vitest + Pytest runs.
2. **UI Layering Boundary:** Files under `src/app/**/page.tsx` and `src/components/**` must NEVER import `fs`, `node:fs`, `child_process`, `pg`, `@/lib/db/*`, `@/lib/sources/*`, `@/lib/strategies/*`, `@/lib/prediction/*`, `@/lib/market/wear`, or `@/lib/fixtures/*`.
3. **Production Security:** Zero references to `POESESSID`; zero secrets in `NEXT_PUBLIC_*`; production routes under `src/app/api/cron/**` and `src/app/api/refresh/**` must never read `POT_LOCAL_DATABASE_URL`.
4. **Source HTTP Rule:** All source adapters under `src/lib/sources/**` must use `src/lib/sources/http.ts` (`fetchJson` / `fetchText` with User-Agent + retry/backoff), never raw `fetch`.
5. **Git Ignore Discipline (`.gitignore`):** Never commit `.env*` (except `.env.example`), `.codegraph/`, `data/*.json`, `data/*.jsonl`, `data/*.db`, `research/.venv/`, `research/data/`, `*.parquet`, `*.egg-info/`, `.pytest_cache/`.

### 2.4 Market & Quantitative Modeling Hard Constraints
1. **1H Lag Clock (Anti-Lookahead):** Hourly granularity (`1H`) with 1-bar visibility lag. Decisions at hour `t` see strictly `<= B_{t-1}`; execution proxy is `B_{t+1}` with directional slippage and 3 fill branches (`full`, `partial + orphan unwind`, `zero`).
2. **Asymmetric Per-Unit Gold Tax (`Method #16`):** PoE2 Alva/Ange Currency Exchange charges gold on the **received ("You Want") side**, scaled by unit count and item tier, with **no refund on cancel/partial fill**. Buying bulk raw materials or selling high-value items into Exalted burns gold rapidly; settling into Divine/Chaos saves 63%–560% gold.
3. **Season Resets & Exalted Inflation:** Historical leagues saw `4.3x`–`76.2x` Exalted inflation. Idle capital is always valued/held in a fixed consumption basket (`50% Divine + 30% Chaos + 20% Exalted`). No state carries across season resets.
4. **No Short Selling:** Non-negative inventory positions only.

---

## 3. Complete Repository & Module Map

### 3.1 Next.js Web Pages (`src/app/**/page.tsx`)
| Route | File | Purpose |
| --- | --- | --- |
| `/` & `/dashboard` | `src/app/page.tsx`, `src/app/dashboard/page.tsx` | Main market overview, movers, health, strategy highlights |
| `/scanner` | `src/app/scanner/page.tsx` | Legacy baseline/experimental strategy scanner |
| `/strategies/[id]` | `src/app/strategies/[id]/page.tsx` | Detailed route & fee/wear breakdown for a strategy |
| `/market` & `/market/[assetId]` | `src/app/market/page.tsx`, `src/app/market/[assetId]/page.tsx` | Full asset browser, hourly history, OHLC & volume |
| `/quant` | `src/app/quant/page.tsx` | Legacy quant signal scanner & replay |
| `/backtest` | `src/app/backtest/page.tsx` | Legacy backtest replay & persisted run history |
| `/sources` | `src/app/sources/page.tsx` | Data source registry, freshness & ingestion health |
| **`/online`** | **`src/app/online/page.tsx` + `src/components/OnlineAdvisorPanel.tsx`** | **New Route A Quant Console:** live Stage 6 LightGBM v2 + `#20` CVaR-95% batch orders, `#4` Huber FX low-gold routes, `#22`/`#21` guards, `#28` live calibration receipt form, `#21` one-click official PoE2 patch fetcher |

### 3.2 HTTP API Endpoints (`src/app/api/`)
- **Core / Legacy APIs (Preserved Unchanged):**
  - `GET /api/market`, `GET /api/market/[assetId]`, `GET /api/market/[assetId]/history`
  - `GET /api/strategies`, `GET /api/strategies/[id]`, `GET /api/strategies/benchmark`
  - `GET /api/quant`, `GET /api/quant/backtest`
  - `GET /api/backtest`, `GET /api/backtest/history`
  - `GET /api/sources`, `GET /api/ingestion`
  - `POST /api/refresh`, `GET /api/cron/refresh`
- **New Route A Online Quant APIs (Additive):**
  - `GET /api/online/plan` (`src/app/api/online/plan/route.ts`) — Runs `buildOnlineHourlyPlan()` on cached `MarketState`. Query params: `capitalEx`, `goldBalance`, `lockedGold`, `reserveExitGold`, `bufferGold`, `hourlyGoldIncome`, `mode=strict_tail_gate|guided`, `regime=abundant|transition|tight`, `maxOrders`, `format=json|markdown`.
  - `GET / POST /api/online/calibration` (`src/app/api/online/calibration/route.ts`) — Reads Method `#28` calibration summary (`GET`) or appends a manual `trade` / `reforge_drop` receipt to `data/calibration-receipts.jsonl` (`POST`).
  - `GET / POST /api/online/events` (`src/app/api/online/events/route.ts`) — Reads Method `#21` event monitor summary & active 24h `#24` freeze alerts (`GET`) or extracts/records pasted patch/KOL text (`POST`).
  - `POST /api/online/events/fetch` (`src/app/api/online/events/fetch/route.ts`) — Pulls latest official PoE2 announcements from Steam Public Web API (`appid=2694490`), runs NLP extraction, deduplicates via SHA-256, and stamps strict `firstKnownUtc`.

### 3.3 Route A Production Online Quant Engine (`src/lib/online/`)
| File | Methods Covered | Key Implementation Details |
| --- | --- | --- |
| `src/lib/online/lgbmTree.ts` | `#12` | Pure-TS zero-dependency LightGBM `dump_model()` binary tree evaluator. Auto-loads `artifacts/models/stage6_lgbm_v2` (3-seed bagged `q50`/`q10` + conformal `q10` shift `-0.0483`, falling back to `stage3_lgbm_v1`). Verified `< 1e-6` against Python on all 50 v1 + 50 v2 full-precision float64 golden fixtures. |
| `src/lib/online/goldScheduler.ts` | `#16`, `#17`, `#18`, `#19`, `#20` | Shared SSOT loader for `config/domain/*`. Implements directional receive-side gold fees (`legGoldCost`), free gold $U_t = B_t - L_t - R_t(I) - b$, 3-state hysteresis regime + farming opportunity shadow price $\lambda_t$, optimal Divine/Chaos/Exalted settlement selector, `#19` iterative greedy scheduler, and **`#20` exact discrete CVaR-95% branch-and-bound optimizer (`scheduleBatchesCvar95`, `S=20` stratified scenarios, `< 2 ms`, zero native deps)**. |
| `src/lib/online/huberFx.ts` | `#4` | Extracts exact bilateral FX rates (`toVolumeTraded / fromVolumeTraded` when present; Exalted-anchor corrected fallback avoiding naive `p1/p2` squared-error distortion), solves volume-weighted (`vol^0.75`) Huber IRLS via Jacobi-preconditioned Conjugate Gradient (`< 5 ms` on 563-node graph), flags anomalous edges, and ranks 1-hop vs 2-hop Divine/Chaos/Exalted conversion routes by `FX loss + gold * lambda_t`. |
| `src/lib/online/hourlyAdvisor.ts` | `#1`, `#3`, `#4`, `#12`, `#16–#22`, `#24`, `#28` | Master hourly orchestrator (`buildOnlineHourlyPlan`). Resolves the 12 core clean deterministic recipes (`delirium_emotion_3to1`, `splinter_combine`, `shard_combine`), computes all **35 Stage 6 causal features**, applies `#21` rule-change freeze + `#22` MAD anomaly guard + `#3` negative-spread guard + `#24` Rule #6 (14d 99th-pct jump stress cap + >55d/75d late-season taper), scores with `stage6_lgbm_v2`, schedules via `#20` CVaR-95% (`gamma=0.5`, default) or `#19` greedy, and auto-applies `#28` shrunk gold multiplier once `>= 5` live receipts are logged. |
| `src/lib/online/calibrationLedger.ts` | `#28`, `#2` | Append-only JSONL ledger (`data/calibration-receipts.jsonl`). Tracks gold fee error ratio (empirical-Bayes shrunk toward `1.0` with prior `n0=10`), fill/orphan rates, sell timing bias, realized ROI vs `predQ50`, empirical `q10` breach rate, and Reforging Bench empirical drop weights. |
| `src/lib/online/eventMonitor.ts` & `patchFetcher.ts` | `#21`, `#24` | Shared SSOT `event_lexicon.v1.json` entity + direction extractor (661-asset catalog + 1-hop recipe propagation), SHA-256 deduplication (`data/events-ledger.jsonl`), automatic 24h `#24` hard freeze trigger on rule changes, and live Steam PoE2 news fetcher (`ISteamNews/GetNewsForApp/v2?appid=2694490`). |

### 3.4 Legacy Core & Persistence Modules (`src/lib/`)
- **Sources (`src/lib/sources/`):** `poe2scout.ts` (primary, additive bilateral fields `fromVolumeTraded`, `toVolumeTraded`, `fromHighestStock`, `toHighestStock` added in `tests/unit/bilateralPairs.test.ts`), `poeNinja.ts`, `poe2db.ts`, `http.ts`, `sourceRegistry.ts`.
- **Database (`src/lib/db/`):** 18 Postgres tables defined in `schema.ts`: `pot_schema_migrations`, `ingestion_runs`, `assets`, `asset_aliases`, `market_snapshots_hourly`, `exchange_pairs_hourly` (stores bilateral volumes/stock in `metadata`), `item_history_hourly`, `daily_market_stats`, `source_health`, `raw_samples`, `strategies`, `strategy_runs`, `strategy_edges`, `strategy_playbooks`, `quant_signal_runs`, `quant_signals`, `backtest_runs`, `backtest_trades`.
- **Local Hourly Docker Collector:** `scripts/local-hourly-collector.mjs`, `Dockerfile.local-collector`, `docker-compose.local.yml` (`profiles: ["collector"]`). Refreshes live 17-category snapshots + bilateral pairs every hour into local Postgres (`POT_LOCAL_DATABASE_URL`) and `data/market-state.json`.
- **CLI (`src/cli/index.ts`):** All legacy commands preserved (`ingestion`, `db`, `sources`, `data`, `sync`, `scan`, `benchmark`, `quant`, `phase`, `deploy`, `backtest`, `report`) plus additive Route A commands:
  - `npm run cli -- online plan [--capital-ex 1000] [--gold 150000] [--mode strict_tail_gate|guided] [--refresh] [--format markdown|json]`
  - `npm run cli -- calibration report [--format markdown|json]`
  - `npm run cli -- calibration log --recipe <id> --est-gold <n> --actual-gold <n> --ordered-qty <n> --filled-qty <n> --est-roi <r> --actual-roi <r> [--pred-q10 <r>] [--settlement divine|chaos|exalted] [--actual-sell-min <m>] [--orphan]`
  - `npm run cli -- calibration reforge --pool <id> --input <assetId> --output <assetId> [--batches 1]`
  - `npm run cli -- events fetch [--count 10] [--format markdown|json]`

---

## 4. SSOT Configs (`config/domain/`) & 35-Feature Production Model (`artifacts/models/stage6_lgbm_v2/`)

### 4.1 Domain SSOT Configs (Shared Identically by TypeScript & Python)
- `config/domain/seasons.json` — Chronological metadata for the 5 softcore PoE2 leagues (`dawn-of-the-hunt`, `rise-of-the-abyssal`, `fate-of-the-vaal`, `runes-of-aldur`, `forbidden-rites`).
- `config/domain/gold_fee_schedule.v1.json` — Receive-side per-unit gold fees across all 17 categories + major asset overrides (`calibration_status: "community_prior_uncalibrated"` until Method `#28` completes).
- `config/domain/recipes.v1.json` — 12 verified deterministic core recipes (with cross-league aliases `Distilled` ↔ `Liquid` emotions), Rune 3:1 pattern rules (excluded from production after Phase 1 proved `-9,554` basket loss), and 3 probabilistic Reforging Bench pools (`essences`, `catalysts`, `soul_cores`).
- `config/domain/risk_limits.v1.json` — Clock lags, slippage model, 3 liquidity-tiered execution branches, consumption basket weights, and account profiles.
- `config/domain/currency_exchange_catalog.v1.json` — Full 661-asset catalog across all 17 `poe2scout` Currency Exchange categories with liquidity tiers (`S_hub`..`D_thin`) and hub connectivity.
- `config/domain/event_lexicon.v1.json` — Bilingual EN/ZH keyword lexicon for Method `#21` (`rule_change_freeze`, `supply_down`, `supply_up`, `demand_up`, `demand_down`) + category keywords.

### 4.2 Production Model (`stage6_lgbm_v2_bagged3_conformal`)
- **Files:** `artifacts/models/stage6_lgbm_v2/{manifest.json, model_q50_seed{0,1,2}.json, model_q10_seed{0,1,2}.json, golden_fixtures.json}`.
- **Training Data:** Trained on 4 prior leagues (`62,518` rows), chronological last-15% inner-val early stopping + conformal shift (`-0.0483`), strict blind test on `Forbidden Rites 0.5.5` (`9,651` rows).
- **35 Strictly Causal Features (`<= B_{t-1}`):**
  - `0..2`: `obs_gross_spread`, `spread_zscore_24h`, `spread_change_6h`
  - `3..6`: `in_ret_6h`, `in_ret_24h`, `out_ret_6h`, `out_ret_24h`
  - `7..13`: `log_vol_in`, `log_vol_out`, `log_vol_ratio_in_out`, `hourly_vol_in`, `hourly_vol_out`, `day_ahead_pred_vol_ratio_in`, `day_ahead_pred_vol_ratio_out`
  - `14..18`: `gold_per_ex_buy`, `gold_per_ex_sell_opt`, `input_qty_log`, `days_since_launch`, `season_phase_num`
  - `19..24`: `sin_hod`, `cos_hod`, `sin_dow`, `cos_dow`, `mad_anomaly_in`, `mad_anomaly_out`
  - `25..29`: `chain_upstream_spread`, `chain_downstream_spread`, `family_median_spread`, `is_delirium_family`, `is_splinter_family`
  - `30..34` (Stage 6 additions): `spread_ewma_ratio_12h`, `spread_positive_streak_24h`, `vol_stability_24h`, `basket_ret_24h`, `recipe_gold_to_profit_ratio`

---

## 5. Offline Research Suite (`research/`), Empirical Results & Cloud Index

### 5.1 Python Research Codebase (`research/pot_research/` & `research/scripts/`)
- **Core Infra:** `gold_fees.py`, `recipes.py`, `simulator.py`, `gold_scheduler.py`, `risk_guard.py`, `stat_models.py`, `event_nlp.py`.
- **Stage Engines & Runners:**
  - Stage 0: `baseline.py` / `run_stage0_audit.py` → `docs/research/stage0_baseline_audit.{md,json}`
  - Stage 1: `stage1_engine.py` / `run_stage1_ablation.py` → `docs/research/stage1_ablation_report.{md,json}`
  - Phase 1: `huber_fx.py` / `run_phase1_fx_and_clean_baseline.py` → `docs/research/phase1_huber_fx_and_s1b_clean.{md,json}`
  - Stage 2: `stage2_engine.py` / `run_stage2_ablation.py` → `docs/research/stage2_ablation_report.{md,json}`
  - Stage 3: `day_ahead.py`, `probabilistic_recipes.py`, `second_order_lp.py`, `ml_ranker.py` / `run_stage3_ablation.py` → `docs/research/stage3_ablation_report.{md,json}`
  - Stage 4 (Colab T4 GPU): `stage4_deep_models.py` / `run_stage4_deep_ablation.py` → `docs/research/stage4_deep_ablation_report.{md,json}`
  - Stage 5: `stage5_capstone.py` / `run_stage5_capstone.py` → `docs/research/stage5_capstone_report.{md,json}`
  - Stage 6 (Colab T4 GPU): `stage6_optimized.py` / `run_stage6_optimized_ablation.py` → `docs/research/stage6_optimized_report.{md,json}`
  - Data & Sync: `collect_currency_exchange_catalog.py`, `fetch_poe2scout_history.py`, `sync_to_gdrive.py`.
- **28-Method Master Scorecard:** `docs/research/all_28_methods_master_scorecard.md`.
- **Interactive Visual Report Artifact:** `/Users/myiz/.gemini/antigravity/brain/666d891b-af68-417c-a551-8feb4456865b/pot_quant_visual_report.html`.

### 5.2 Headline Verified Blind Test Results (`Forbidden Rites 0.5.5`, `mapping_50k_per_day`, `B_{t-1} → B_{t+1}`)
- **Stage 0 Legacy Baseline:** `-88.5%` to `-91.8%` Real Basket ROI (Exalted inflation & receive-side gold trap).
- **Stage 1b + Phase 1 Clean + `#22` MAD:** `+579.9%` ROI (`+119.87 / 100k Gold`, `77.1%` WR, `3.2%` MaxDD).
- **Stage 3 `S3_lgbm_v1` (Greedy):** `+797.1%` ROI (`+166.76 / 100k Gold`, `93.0%` WR, `1.0%` MaxDD).
- **Stage 5 `S3_lgbm_v1` + `#20` CVaR MILP (`γ=0.5`):** `+933.2%` ROI (`+195.42 / 100k Gold`, `93.7%` WR, `1.1%` MaxDD).
- **Stage 6 Local Production (`S6_lgbm_v2` 3-Seed Conformal + `#20` CVaR + `#24` Stress/EOS):** **`+902.3%` ROI**, **`+188.96 / 100k Gold`**, **`97.4%` WR**, `1.1%` MaxDD (Fold 1 MaxDD cut 70%: `3.0% → 0.9%`).
- **Stage 6 Lowest-DD Champion (`S6_tri_ensemble` + `#20` CVaR + `#24`):** **`+899.5%` ROI**, `96.4%` WR, **`0.5%` MaxDD** (`S6_lstm_v2` `0.4%` MaxDD).
- **Stage 6 All-Time Peak Champion (`S6_patchtst_v2` RevIN + `#20` CVaR + `#24`):** **`+950.9%` ROI**, **`+199.08 / 100k Gold`**, **`95.9%` WR**, `1.1%` MaxDD.
- **Method `#1` Subpath ② (`raw_inv_craft` — crafting self-farmed materials):** **`+1,253.28 / 100k Gold`** (`7.6x` `no_inv_craft`), `98.4%` WR, `0.1%` MaxDD.
- **Method `#25` Latency Decay (`S3_lgbm` blind):** `0h: +793.9%` → `1h: +797.1%` → `2h: +777.8%` → `3h: +760.8%` (`95.4%` retention at +3h lag).

### 5.3 Google Drive & Colab Notebook Index (`MyDrive/pot-research/`)
- Root Folder: `1Fa9RhfgDFkcs0Ao5BOAPNddD5CfLL0c7`
- `data/parquet/`: `1Bo2ASJdBJRvWdeAqFLRW40rmSy4PpVFy` (8,008,958 1H rows across 6 leagues + catalog + bilateral pairs)
- `config/`: `1FvmvnVtA2v7fPDLr1b8NM5s1WERafsNj`
- `models/`: `10fAa3NqR0ku6-pWMDVIHDz9iAuJVvdCq` (`stage3_lgbm_v1`, `stage6_lgbm_v2`)
- `reports/`: `1N7YGyWzRyXZ-T5vWT7wxKBWczFgXtsYB` (`stage0`..`stage6`, `all_28_methods_master_scorecard.md`: `1wEdUSyPzWi2IomxXvbOaRsUHKx0BQpnN`)
- `notebooks/` (`1cDPyBq3gTXe-HlAQJpXfPva312xG6tkT`):
  - `00_stage0_baseline_audit.ipynb`: `1D-_ZuDGfZGXX1tFO6k99-fZzp02MgLKT`
  - `01_stage1_gold_scheduler_ablation.ipynb`: `1kFNawqqgQH073PBxGZy0z2TGI27dfmNi`
  - `02_stage2_stat_arb_and_risk_ablation.ipynb`: `180CgfgEdhO7i05Qqe9CvdbpQMmhREmza`
  - `03_stage3_ml_ranker_and_ablation.ipynb`: `1QyPDnwyxhbeevUyW2HeuA0iC2gEAE6xD`
  - `04_stage4_gpu_deep_models_ablation.ipynb`: `1iP25z5Q8LkM480Cdk0Mau6060TAgPP3j`
  - `05_stage5_cvar_milp_and_28_method_capstone.ipynb`: `11tagf_0ZYipsnnfAQx4gYmbO-hjYCKQY`
  - `06_stage6_optimized_ensemble_gpu.ipynb`: `11h4zu3tVoXPr90AwT90cypdKLvwepYuh`

---

## 6. CodeGraph Local Index

- **Binary:** `/Users/myiz/.local/bin/codegraph`
- **Database:** `/Users/myiz/POT/.codegraph/codegraph.db` (`20.04 MB`, WAL mode, gitignored)
- **Current Index Stats (rebuilt from scratch):** `228` files (`156` TS, `38` Python, `26` TSX, `5` JS, `3` YAML) · `5,793` nodes (`1,399` functions, `363` type aliases, `55` classes, `31` routes) · `16,805` edges.
- **Useful Commands for Fast Navigation:**
  ```bash
  codegraph status                             # Check freshness
  codegraph sync                               # Incremental sync after edits
  codegraph explore "buildOnlineHourlyPlan"    # Source + call graph in one shot
  codegraph callers scheduleBatchesCvar95      # Find all callers
  codegraph impact legGoldCost                 # Blast radius before refactoring
  ```

---

## 7. Verification Suite & Commands

Run before every commit:
```bash
npm run typecheck
npm run lint
npx vitest run tests/unit/onlineInference.test.ts tests/unit/onlineEvents.test.ts tests/unit/bilateralPairs.test.ts tests/unit/sources.test.ts tests/unit/db.test.ts tests/unit/repoGuardrails.test.ts tests/unit/strategies.test.ts tests/unit/dashboardPage.test.ts
research/.venv/bin/pytest research/tests/ -v
```
Last verified baseline: `typecheck` PASS, `lint` 0 warnings, Vitest `142/142` PASS, Pytest `20/20` PASS.

---

## 8. Known Technical Gotchas & Operational Nuances

1. **`poe2scout` Pair History Gap:** `GET /poe2/Leagues/{league}/Currencies/Pairs/{c1}/{c2}/History` returns `History: []` across all leagues upstream. Longitudinal bilateral pair history must be collected locally via `npm run collector:local:up` (requires Docker Desktop / OrbStack daemon running).
2. **`poe2scout` `RelativePrice` Direction Trap (Solved):** Never compute bilateral FX rate as naive `p1 / p2` (squares mispricing error). Prefer `toVolumeTraded / fromVolumeTraded` when present; otherwise use the exact Exalted-anchor formula in `research/pot_research/huber_fx.py` and `src/lib/online/huberFx.ts`.
3. **Golden Fixture Float Precision (Solved):** Never round features in `golden_fixtures.json` — 8-decimal rounding can flip LightGBM `<=` split thresholds. Keep full IEEE-754 float64.
4. **Win Rate Interpretation:** Backtest win rate (`93%–97.4%`) evaluates 3-branch **expected** currency net PnL (`exp_pnl > 0`) per trade. Real discrete single-ticket win rate will naturally sit slightly lower (~`80%–90%`) when occasional partial-fill orphan legs occur, converging to expected ROI over dozens of tickets.
5. **Google Drive Rate Limits:** Batch Drive operations must include `~1.5s` pacing + exponential backoff (`research/scripts/sync_to_gdrive.py`).

---

## 9. Prioritized Next Steps

1. **Immediate (Live Real-World Validation — Method `#28`):**
   - Start Docker Desktop / OrbStack → `npm run collector:local:up`.
   - Start local web console → `npm run dev` → open `http://localhost:3000/online`.
   - Execute 5–20 small real tickets (1–3 batches; keep idle capital in Divine/Chaos basket; settle outputs in recommended Divine/Chaos) and record actual gold, filled qty, sell minutes, and realized ROI via `/online` or `npm run cli -- calibration log`.
   - After 5–20 receipts: calibrate `config/domain/gold_fee_schedule.v1.json` (update `calibration_status`), verify empirical `q10` tail breach rate `<= 12%` and orphan rate, and if Reforging Bench drops were logged (`calibration reforge`), re-evaluate Method `#2` with real empirical drop weights.
2. **Optional Engineering Enhancement — Local Neural Ensemble Export:**
   - Export compact JSON/ONNX weights for Stage 6 `RevINPatchTSTv2` (`+950.9%` blind ROI) and/or `ResidualSharedLSTMv2` (`0.4%` blind MaxDD) from Colab Notebook `06` into `artifacts/models/stage6_ensemble_v2/`, implement pure-TS forward pass with 50 golden fixtures (`< 1e-5` parity), and expose a toggle on `/online` between `stage6_lgbm_v2` and `stage6_tri_ensemble`.
