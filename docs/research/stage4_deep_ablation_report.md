# Stage 4 GPU Deep Learning Ablation (#13 GNN / #14 Shared LSTM / #15 PatchTST vs #12 LightGBM)

- Generated UTC: `2026-12-10T01:56:01.937401+00:00`
- Identical Walk-Forward Folds (#27) & `B_{t-1} -> B_{t+1}` strict execution (`mapping_50k_per_day`, strict q10 tail gate).

## 1. OOS Statistical Comparison

| Fold | Test Season | Model | OOS MAE (q50) | OOS Corr (q50) | q10 Tail Rate | Top-20% ROI | Bot-20% ROI |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `S3_lgbm_12_ref` | 0.1937 | +0.417 | 16.3% | +38.2% | -1.6% |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `S4_gnn_13` | 0.1943 | +0.386 | 12.7% | +36.8% | +0.7% |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `S4_lstm_14` | 0.1907 | +0.411 | 10.7% | +37.5% | +0.2% |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `S4_patchtst_15` | 0.1937 | +0.389 | 11.1% | +36.6% | +0.2% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `S3_lgbm_12_ref` | 0.1333 | +0.704 | 12.5% | +54.6% | -1.2% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `S4_gnn_13` | 0.1416 | +0.699 | 9.7% | +54.8% | -1.7% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `S4_lstm_14` | 0.1318 | +0.708 | 10.4% | +55.0% | -2.1% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `S4_patchtst_15` | 0.1375 | +0.693 | 8.9% | +55.2% | -1.3% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `S3_lgbm_12_ref` | 0.1584 | +0.366 | 11.3% | +29.4% | +0.7% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `S4_gnn_13` | 0.1600 | +0.395 | 14.1% | +30.0% | -1.0% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `S4_lstm_14` | 0.1558 | +0.406 | 12.0% | +31.3% | -2.0% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `S4_patchtst_15` | 0.1570 | +0.386 | 9.7% | +29.9% | -0.9% |

## 2. End-to-End OOS Trading Comparison (`mapping_50k_per_day`)

| Fold | Test Season | Model | Trades | Real Basket ROI | Real Gain / 100k Gold | Win Rate | MaxDD (Real) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `S3_lgbm_12_ref` | 4835 | +3952.3% | +561.52 | 87.5% | 3.0% |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `S4_gnn_13` | 4503 | +3670.9% | +544.04 | 87.5% | 2.7% |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `S4_lstm_14` | 4589 | +3826.8% | +590.11 | 90.4% | 1.4% |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `S4_patchtst_15` | 4501 | +3078.0% | +511.92 | 89.5% | 1.7% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `S3_lgbm_12_ref` | 4849 | +430.8% | +68.24 | 90.4% | 2.3% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `S4_gnn_13` | 4510 | +405.5% | +68.61 | 90.8% | 2.2% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `S4_lstm_14` | 4362 | +409.8% | +74.21 | 91.5% | 0.8% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `S4_patchtst_15` | 4823 | +441.8% | +75.33 | 90.2% | 1.7% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `S3_lgbm_12_ref` | 1745 | +797.1% | +166.76 | 93.0% | 1.0% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `S4_gnn_13` | 1688 | +786.9% | +164.68 | 93.4% | 1.0% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `S4_lstm_14` | 1817 | +815.4% | +170.61 | 92.3% | 0.6% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `S4_patchtst_15` | 1651 | +825.2% | +172.50 | 93.4% | 0.7% |
