# Stage 6 Comprehensive Optimization Report (35-Feature v2 + 3-Seed Bagging + RevIN PatchTST + Residual LSTM + Conformal q10 + #20 CVaR MILP + #24 Stress/EOS)

- Generated UTC: `2026-12-10T02:38:02.509068+00:00`
- Exported Artifact: `/content/drive/MyDrive/pot-research/models/stage6_lgbm_v2/manifest.json`
- Strict Walk-Forward (#27): chronological inner-val early stopping & conformal shift ONLY on train seasons; zero test leakage.

## 1. OOS Statistical Quality Comparison (Before vs After Optimization)

| Fold | Test Season | Model | OOS MAE (q50) | OOS Corr (q50) | q10 Tail Rate | Conformal Shift | Top-20% ROI | Bot-20% ROI |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `S6_lgbm_v2` | 0.1927 | +0.390 | 8.4% | -0.0479 | +36.5% | -0.6% |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `S6_lstm_v2` | 0.1924 | +0.402 | 10.0% | -0.0143 | +37.4% | -0.7% |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `S6_patchtst_v2` | 0.1946 | +0.394 | 9.2% | -0.0354 | +35.8% | -1.1% |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `S6_tri_ensemble` | 0.1919 | +0.405 | 8.6% | -0.0008 | +37.6% | -1.1% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `S6_lgbm_v2` | 0.1310 | +0.713 | 5.3% | -0.0409 | +55.1% | -1.6% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `S6_lstm_v2` | 0.1419 | +0.699 | 7.7% | -0.0220 | +53.8% | -2.0% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `S6_patchtst_v2` | 0.1405 | +0.704 | 6.4% | -0.0270 | +54.4% | -2.2% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `S6_tri_ensemble` | 0.1355 | +0.712 | 5.8% | +0.0016 | +55.2% | -2.1% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `S6_lgbm_v2` | 0.1565 | +0.378 | 6.1% | -0.0483 | +29.8% | -0.5% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `S6_lstm_v2` | 0.1564 | +0.393 | 7.8% | -0.0229 | +29.2% | -2.0% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `S6_patchtst_v2` | 0.1572 | +0.384 | 7.4% | -0.0394 | +29.3% | -1.2% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `S6_tri_ensemble` | 0.1554 | +0.391 | 6.7% | +0.0027 | +29.4% | -1.2% |

## 2. End-to-End OOS Trading Comparison (`mapping_50k_per_day`, Greedy vs Unified `#20 CVaR + #24 Stress/EOS`)

| Fold | Test Season | Variant | Trades | Real Basket ROI | Real Gain / 100k Gold | Win Rate | MaxDD (Real) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `S6_lgbm_v2_greedy` | 4252 | +3259.6% | +544.25 | 91.2% | 2.6% |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `S6_lgbm_v2_plus_cvar20_stress24` | 2313 | +3811.4% | +660.78 | 91.6% | 0.9% |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `S6_lstm_v2_greedy` | 4289 | +3259.3% | +547.21 | 89.7% | 1.3% |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `S6_lstm_v2_plus_cvar20_stress24` | 2548 | +3756.1% | +650.17 | 90.1% | 1.1% |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `S6_patchtst_v2_greedy` | 4488 | +3596.9% | +583.86 | 90.1% | 1.2% |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `S6_patchtst_v2_plus_cvar20_stress24` | 2563 | +4029.7% | +679.25 | 89.9% | 2.0% |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `S6_tri_ensemble_greedy` | 4238 | +3269.4% | +558.91 | 91.0% | 1.2% |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `S6_tri_ensemble_plus_cvar20_stress24` | 2471 | +3807.6% | +668.84 | 91.0% | 1.0% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `S6_lgbm_v2_greedy` | 4174 | +404.5% | +70.13 | 93.0% | 3.2% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `S6_lgbm_v2_plus_cvar20_stress24` | 1853 | +449.9% | +78.32 | 92.7% | 2.9% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `S6_lstm_v2_greedy` | 4352 | +404.3% | +77.22 | 92.5% | 0.6% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `S6_lstm_v2_plus_cvar20_stress24` | 1882 | +442.8% | +84.86 | 92.1% | 0.5% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `S6_patchtst_v2_greedy` | 4042 | +395.8% | +67.23 | 91.8% | 1.6% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `S6_patchtst_v2_plus_cvar20_stress24` | 1882 | +442.0% | +75.39 | 91.5% | 1.5% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `S6_tri_ensemble_greedy` | 4208 | +407.0% | +73.53 | 93.0% | 1.4% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `S6_tri_ensemble_plus_cvar20_stress24` | 1887 | +447.5% | +81.16 | 92.7% | 1.3% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `S6_lgbm_v2_greedy` | 1443 | +826.2% | +172.61 | 97.0% | 0.7% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `S6_lgbm_v2_plus_cvar20_stress24` | 899 | +902.3% | +188.96 | 97.4% | 1.1% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `S6_lstm_v2_greedy` | 1563 | +792.5% | +165.61 | 95.2% | 0.4% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `S6_lstm_v2_plus_cvar20_stress24` | 969 | +871.2% | +182.39 | 96.0% | 0.4% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `S6_patchtst_v2_greedy` | 1595 | +854.8% | +178.63 | 95.3% | 0.4% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `S6_patchtst_v2_plus_cvar20_stress24` | 994 | +950.9% | +199.08 | 95.9% | 1.1% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `S6_tri_ensemble_greedy` | 1511 | +823.0% | +172.11 | 95.8% | 0.4% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `S6_tri_ensemble_plus_cvar20_stress24` | 948 | +899.5% | +188.34 | 96.4% | 0.5% |
