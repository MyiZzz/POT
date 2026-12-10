# Stage 5 Capstone Ablation Report (#20 CVaR MILP + #1 3-Subpaths + #24 Stress/EOS Cap + #25 Champion Decay)

- Generated UTC: `2026-12-10T02:07:11.034446+00:00`
- Identical Walk-Forward Folds (#27) on Stage 3 LightGBM signals under strict `B_{t-1} -> B_{t+1}` execution (`mapping_50k_per_day`).

## 1. Method #20 CVaR-95% Integer Programming (MILP) vs Method #18+#19 Greedy Batch Scheduler

| Fold | Test Season | Scheduler | Trades | Real Basket ROI | Real Gain / 100k Gold | Win Rate | MaxDD (Real) | Solve Time (ms/hr) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `M18_19_greedy_scheduler` | 4835 | +3952.3% | +561.52 | 87.5% | 3.0% | 0.05 |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `M20_cvar95_milp_g0.5` | 2727 | +4383.0% | +650.62 | 87.9% | 2.8% | 1.27 |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `M20_cvar95_milp_g1.5` | 2048 | +4380.3% | +663.93 | 88.0% | 2.3% | 0.89 |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `M18_19_greedy_scheduler` | 4849 | +430.8% | +68.24 | 90.4% | 2.3% | 0.05 |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `M20_cvar95_milp_g0.5` | 2150 | +484.9% | +77.00 | 89.3% | 2.1% | 0.87 |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `M20_cvar95_milp_g1.5` | 1529 | +404.4% | +64.42 | 93.0% | 2.4% | 0.47 |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `M18_19_greedy_scheduler` | 1745 | +797.1% | +166.76 | 93.0% | 1.0% | 0.05 |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `M20_cvar95_milp_g0.5` | 1052 | +933.2% | +195.42 | 93.7% | 1.1% | 0.42 |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `M20_cvar95_milp_g1.5` | 921 | +877.4% | +183.93 | 95.0% | 1.1% | 0.34 |

## 2. Method #1 Three Subpaths Attribution & Method #24 Rule #6 (Stress-Backsolved Cap + EOS Perishable Shrink)

| Fold | Test Season | Path / Guard Variant | Trades | Real Basket ROI | Real Gain / 100k Gold | Win Rate | MaxDD (Real) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `M1_sell_finished_then_restock` | 1973 | +4265.1% | +660.00 | 87.8% | 2.7% |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `M1_raw_inv_craft` | 2363 | +8507.6% | +1618.68 | 94.9% | 0.5% |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `M1_no_inv_craft` | 1721 | +3469.0% | +524.50 | 86.1% | 3.7% |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | `M1_no_inv_craft_plus_rule24_stress_eos` | 1932 | +3087.2% | +514.90 | 86.4% | 1.1% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `M1_sell_finished_then_restock` | 562 | +313.1% | +54.56 | 92.2% | 2.9% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `M1_raw_inv_craft` | 2444 | +2897.4% | +1026.79 | 98.7% | 0.2% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `M1_no_inv_craft` | 475 | +237.7% | +37.65 | 91.2% | 3.8% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | `M1_no_inv_craft_plus_rule24_stress_eos` | 482 | +231.7% | +36.75 | 90.9% | 3.8% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `M1_sell_finished_then_restock` | 584 | +1037.8% | +216.77 | 94.0% | 1.1% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `M1_raw_inv_craft` | 1469 | +5623.1% | +1253.28 | 98.4% | 0.1% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `M1_no_inv_craft` | 490 | +783.9% | +163.60 | 93.9% | 1.3% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | `M1_no_inv_craft_plus_rule24_stress_eos` | 576 | +769.2% | +160.49 | 94.3% | 1.4% |

## 3. Method #25 Champion Model Latency Decay Curve (`0h` Ideal vs `1h` True PoE2 Clock vs `2h` / `3h`)

| Fold | Test Season | Delay | Trades | Real Basket ROI | Real Gain / 100k Gold | Win Rate | Mean Trade ROI | MaxDD |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | +0h | 4871 | +4121.8% | +583.72 | 89.5% | +23.9% | 2.5% |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | +1h | 4835 | +3952.3% | +561.52 | 87.5% | +24.4% | 3.0% |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | +2h | 4787 | +3677.1% | +523.04 | 87.9% | +22.3% | 4.3% |
| `fold1_oos_fate_of_the_vaal` | Fate of the Vaal | +3h | 4813 | +3339.3% | +479.26 | 87.4% | +23.3% | 6.0% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | +0h | 4828 | +439.7% | +73.06 | 92.0% | +12.0% | 0.6% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | +1h | 4849 | +430.8% | +68.24 | 90.4% | +12.5% | 2.3% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | +2h | 4804 | +411.7% | +68.78 | 88.6% | +12.8% | 1.6% |
| `fold2_oos_runes_of_aldur` | Runes of Aldur | +3h | 4786 | +413.8% | +67.76 | 88.5% | +11.7% | 1.4% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | +0h | 1727 | +793.9% | +165.94 | 92.7% | +19.0% | 0.6% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | +1h | 1745 | +797.1% | +166.76 | 93.0% | +22.6% | 1.0% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | +2h | 1704 | +777.8% | +162.84 | 89.8% | +18.4% | 1.0% |
| `fold3_blind_forbidden_rites` | Forbidden Rites | +3h | 1716 | +760.8% | +159.31 | 90.1% | +17.3% | 1.1% |
