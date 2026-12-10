# Stage 3 Ablation Study Report (Methods #11 Day-Ahead + #12 LightGBM Quantile + #2 Prob Recipes + #7 Second-Order LP)

- Generated UTC: `2026-12-10T01:20:41.953801+00:00`
- Exported Model Artifact: `artifacts/models/stage3_lgbm_v1/manifest.json`
- Walk-Forward Discipline (#27): Expanding season folds, zero lookahead, strict `B_{t-1} -> B_{t+1}` execution.

## 1. Method #12: Multi-Season Walk-Forward LightGBM Quantile Regression (`q50` / `q10`) — OOS Statistical Quality

| Fold | Test Season (OOS) | Train Rows | Test Rows | OOS MAE (q50) | OOS Corr (q50) | q10 Empirical Tail Rate | Top-20% Realized ROI | Bottom-20% Realized ROI | Top Features (Gain) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | 32,252 | 14,729 | 0.1937 | +0.417 | 16.3% | +38.2% | -1.6% | `obs_gross_spread, spread_zscore_24h, days_since_launch, hourly_vol_out` |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | 46,981 | 15,537 | 0.1333 | +0.704 | 12.5% | +54.6% | -1.2% | `obs_gross_spread, spread_zscore_24h, hourly_vol_in, days_since_launch` |
| `fold3_blind_forbidden_rites` | Forbidden Rites | 62,518 | 9,651 | 0.1584 | +0.366 | 11.3% | +29.4% | +0.7% | `obs_gross_spread, spread_zscore_24h, hourly_vol_in, log_vol_in` |

## 2. Method #12 End-to-End OOS Trading Ablation (`S1b_clean_plus_mad22` vs `S3_lgbm`)

| Gold Scenario | OOS Season | Variant | Trades | Real Basket ROI | Real Gain / 100k Gold | Win Rate | Mean Trade ROI | MaxDD (Real) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `mapping_50k_per_day` | Fate of the Vaal | `S1b_clean_plus_mad22_ref` | 6654 | +2510.1% | +301.10 | +77.7% | +23.1% | +6.8% |
| `mapping_50k_per_day` | Fate of the Vaal | `S3_lgbm_q50_q10_guided` | 6009 | +4133.9% | +499.06 | +82.3% | +26.5% | +2.6% |
| `mapping_50k_per_day` | Fate of the Vaal | `S3_lgbm_strict_tail_gate` | 4835 | +3952.3% | +561.52 | +87.5% | +24.4% | +3.0% |
| `zero_income_2m` | Fate of the Vaal | `S1b_clean_plus_mad22_ref` | 2026 | +37.0% | +18.54 | +82.2% | +4.7% | +1.2% |
| `zero_income_2m` | Fate of the Vaal | `S3_lgbm_q50_q10_guided` | 2041 | +50.4% | +25.32 | +89.5% | +5.8% | +0.1% |
| `zero_income_2m` | Fate of the Vaal | `S3_lgbm_strict_tail_gate` | 1924 | +53.6% | +26.92 | +90.1% | +6.0% | +0.4% |
| `mapping_50k_per_day` | Runes of Aldur | `S1b_clean_plus_mad22_ref` | 6015 | +448.8% | +48.39 | +82.0% | +18.7% | +9.7% |
| `mapping_50k_per_day` | Runes of Aldur | `S3_lgbm_q50_q10_guided` | 5487 | +498.8% | +57.58 | +87.0% | +18.2% | +5.7% |
| `mapping_50k_per_day` | Runes of Aldur | `S3_lgbm_strict_tail_gate` | 4849 | +430.8% | +68.24 | +90.4% | +12.5% | +2.3% |
| `zero_income_2m` | Runes of Aldur | `S1b_clean_plus_mad22_ref` | 409 | +31.4% | +15.75 | +94.6% | +17.1% | +0.6% |
| `zero_income_2m` | Runes of Aldur | `S3_lgbm_q50_q10_guided` | 342 | +31.2% | +15.67 | +98.5% | +20.2% | +0.0% |
| `zero_income_2m` | Runes of Aldur | `S3_lgbm_strict_tail_gate` | 352 | +31.1% | +15.62 | +97.7% | +19.7% | +0.1% |
| `mapping_50k_per_day` | Forbidden Rites | `S1b_clean_plus_mad22_ref` | 2897 | +579.9% | +119.87 | +77.1% | +19.9% | +3.2% |
| `mapping_50k_per_day` | Forbidden Rites | `S3_lgbm_q50_q10_guided` | 2097 | +747.6% | +156.32 | +88.2% | +20.9% | +1.7% |
| `mapping_50k_per_day` | Forbidden Rites | `S3_lgbm_strict_tail_gate` | 1745 | +797.1% | +166.76 | +93.0% | +22.6% | +1.0% |
| `zero_income_2m` | Forbidden Rites | `S1b_clean_plus_mad22_ref` | 373 | +225.1% | +113.09 | +87.9% | +20.5% | +2.2% |
| `zero_income_2m` | Forbidden Rites | `S3_lgbm_q50_q10_guided` | 314 | +223.2% | +112.18 | +98.4% | +25.7% | +0.0% |
| `zero_income_2m` | Forbidden Rites | `S3_lgbm_strict_tail_gate` | 297 | +217.9% | +109.52 | +98.3% | +27.1% | +0.0% |

## 3. Method #11: Day-Ahead Electricity-Style Hourly Forecast (Ridge vs Lasso vs Naive Persistence, 5-Season Mean)

| Target | Model | Mean OOS R2 | Mean OOS MAE | Mean OOS Corr |
| --- | --- | ---: | ---: | ---: |
| `log_vol` | `naive_persistence` | +0.9108 | 0.7765 | +0.9554 |
| `log_vol` | `ridge` | +0.9484 | 0.6020 | +0.9739 |
| `log_vol` | `lasso` | +0.9484 | 0.6018 | +0.9739 |
| `volatility` | `naive_persistence` | +0.9602 | 0.0088 | +0.9801 |
| `volatility` | `ridge` | +0.9613 | 0.0101 | +0.9805 |
| `volatility` | `lasso` | +0.9578 | 0.0148 | +0.9803 |

## 4. Method #2: Probabilistic 3:1 Recipes (Monte Carlo Tail-Gated, `mapping_50k_per_day`, Weight Sensitivity)

| Pool | Weight Assumption | 5-Season Trades | Batches Crafted | MC-Gated Skips | Mean Real ROI | Mean Win Rate | Mean MaxDD |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `breach_catalysts_3to1` | `rarity_weighted` | 595 | 5317 | 1724 | -7.3% | +47.0% | +10.9% |
| `breach_catalysts_3to1` | `uniform` | 2178 | 20307 | 108 | +916.4% | +82.0% | +1.7% |
| `essences_regular_3to1` | `rarity_weighted` | 112 | 759 | 310 | +8.6% | +68.7% | +1.6% |
| `essences_regular_3to1` | `uniform` | 396 | 3440 | 11 | +1530.9% | +95.4% | +0.2% |
| `soul_cores_3to1` | `rarity_weighted` | 110 | 599 | 147 | +26.8% | +46.6% | +2.1% |
| `soul_cores_3to1` | `uniform` | 167 | 935 | 88 | +224.1% | +81.3% | +0.5% |

## 5. Method #7: Post-Shock Second-Order Transmission (Recipe Bipartite Graph Local Projection, Pooled 5 Seasons)

| Horizon (h) | Total Shock Events | Mean Beta (Excess Ret) | Mean t-stat | Median Net Trade ROI After Slip |
| ---: | ---: | ---: | ---: | ---: |
| +1h | 2402 | +0.0271 | +0.49 | -7.8% |
| +2h | 2388 | +0.0284 | +0.56 | -8.3% |
| +3h | 2388 | -0.0008 | +0.04 | -6.5% |
| +6h | 2384 | +0.0396 | +0.53 | -7.5% |
| +12h | 2382 | +0.0101 | +0.13 | -6.5% |
