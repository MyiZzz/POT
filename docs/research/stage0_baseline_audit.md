# Stage 0 Baseline Audit Report (Unified 1H Lag + Receive-Side Gold Referee)

- Generated UTC: `2026-12-09T16:26:43.696808+00:00`
- Gold Fee Schedule: `poe2-0.5.5-v1` (receive-side per-unit, no refund on cancel)
- Clock Constraint: Decision at hour `t` uses strictly `<= B_{t-1}`; standard fill executes at `B_{t+1}` with directional slippage + 3 execution branches (`full`, `partial+orphan`, `zero`).

## 1. Historical Dataset & Recipe Diagnostics (5 Seasons)

| Season | Hours | Assets | Verified Det. Recipes | Legacy Prefix Guesses | Misclassified Prob. | Basket Inflation (End/Start Ex) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Dawn of the Hunt | 3,452 | 228 | 38 | 51 | 12 | 76.176x |
| Rise of the Abyssal | 2,422 | 412 | 36 | 134 | 95 | 24.676x |
| Fate of the Vaal | 3,937 | 437 | 36 | 134 | 95 | 4.346x |
| Runes of Aldur | 4,607 | 643 | 41 | 168 | 95 | 51.881x |
| Forbidden Rites | 2,257 | 638 | 42 | 170 | 95 | 10.111x |

## 2. Standard 1H-Lag Baseline Performance (`gold_abundant` vs `gold_constrained`)

| Season | Strategy | Account | Trades | Gold Blocked | Real Basket ROI | Nominal Ex ROI | Full-Fill-Only Real ROI | Win Rate | Total Gold | Ex / 10k Gold | Legacy/True Gold | MaxDD (Real) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Dawn of the Hunt | `baseline_legacy_recipe_3to1` | `gold_abundant` | 279 | 4284 | -94.1% | +351.8% | -89.9% | +98.2% | 1,999,812 | 17.59 | 0.48x | +23.3% |
| Dawn of the Hunt | `baseline_legacy_recipe_3to1` | `gold_constrained` | 77 | 4486 | -98.5% | +13.9% | -98.2% | +93.5% | 149,795 | 9.30 | 1.32x | +23.3% |
| Dawn of the Hunt | `baseline_verified_recipe_legacy_rank` | `gold_abundant` | 354 | 9182 | -98.5% | +17.9% | -98.2% | +72.3% | 1,999,919 | 0.89 | 0.60x | +49.6% |
| Dawn of the Hunt | `baseline_verified_recipe_legacy_rank` | `gold_constrained` | 74 | 9462 | -98.7% | +0.5% | -98.7% | +74.3% | 149,506 | 0.32 | 1.30x | +29.0% |
| Dawn of the Hunt | `baseline_legacy_quant_long_24h` | `gold_abundant` | 59 | 991 | -98.9% | -18.5% | -99.1% | +32.2% | 1,999,927 | -0.92 | 0.33x | +99.1% |
| Dawn of the Hunt | `baseline_legacy_quant_long_24h` | `gold_constrained` | 8 | 1042 | -98.7% | -4.1% | -98.8% | +12.5% | 149,766 | -2.73 | 0.74x | +98.3% |
| Rise of the Abyssal | `baseline_legacy_recipe_3to1` | `gold_abundant` | 564 | 4707 | -86.0% | +245.5% | -76.1% | +78.4% | 1,999,880 | 12.28 | 0.93x | +51.4% |
| Rise of the Abyssal | `baseline_legacy_recipe_3to1` | `gold_constrained` | 114 | 5157 | -94.7% | +30.4% | -92.9% | +67.5% | 149,903 | 20.29 | 2.26x | +48.6% |
| Rise of the Abyssal | `baseline_verified_recipe_legacy_rank` | `gold_abundant` | 121 | 6587 | -93.7% | +54.9% | -92.3% | +78.5% | 1,999,784 | 2.74 | 0.44x | +93.0% |
| Rise of the Abyssal | `baseline_verified_recipe_legacy_rank` | `gold_constrained` | 42 | 6666 | -95.5% | +11.7% | -95.0% | +64.3% | 149,931 | 7.79 | 1.31x | +61.1% |
| Rise of the Abyssal | `baseline_legacy_quant_long_24h` | `gold_abundant` | 65 | 660 | -95.3% | +15.4% | -94.9% | +47.7% | 1,999,858 | 0.77 | 0.36x | +96.2% |
| Rise of the Abyssal | `baseline_legacy_quant_long_24h` | `gold_constrained` | 11 | 714 | -95.9% | +0.4% | -95.9% | +36.4% | 149,837 | 0.24 | 1.00x | +96.7% |
| Fate of the Vaal | `baseline_legacy_recipe_3to1` | `gold_abundant` | 233 | 7588 | +77.5% | +671.4% | +180.8% | +93.6% | 1,999,888 | 33.57 | 0.65x | +33.7% |
| Fate of the Vaal | `baseline_legacy_recipe_3to1` | `gold_constrained` | 62 | 7759 | -67.8% | +40.0% | -53.5% | +88.7% | 149,819 | 26.70 | 1.46x | +38.0% |
| Fate of the Vaal | `baseline_verified_recipe_legacy_rank` | `gold_abundant` | 176 | 9487 | -64.7% | +53.6% | -58.2% | +68.8% | 1,999,920 | 2.68 | 0.82x | +57.1% |
| Fate of the Vaal | `baseline_verified_recipe_legacy_rank` | `gold_constrained` | 38 | 9625 | -76.8% | +1.0% | -76.7% | +60.5% | 149,964 | 0.65 | 1.18x | +56.2% |
| Fate of the Vaal | `baseline_legacy_quant_long_24h` | `gold_abundant` | 67 | 1150 | -72.6% | +19.0% | -69.7% | +46.3% | 1,999,768 | 0.95 | 0.61x | +85.8% |
| Fate of the Vaal | `baseline_legacy_quant_long_24h` | `gold_constrained` | 11 | 1206 | -77.3% | -1.4% | -78.1% | +45.5% | 149,922 | -0.95 | 0.77x | +87.2% |
| Runes of Aldur | `baseline_legacy_recipe_3to1` | `gold_abundant` | 605 | 5217 | -93.7% | +226.1% | -87.2% | +76.5% | 1,999,832 | 11.31 | 0.99x | +56.6% |
| Runes of Aldur | `baseline_legacy_recipe_3to1` | `gold_constrained` | 94 | 5728 | -97.8% | +12.9% | -97.3% | +83.0% | 149,537 | 8.60 | 1.86x | +56.6% |
| Runes of Aldur | `baseline_verified_recipe_legacy_rank` | `gold_abundant` | 121 | 8333 | -96.6% | +76.9% | -95.7% | +74.4% | 1,999,799 | 3.85 | 0.42x | +91.4% |
| Runes of Aldur | `baseline_verified_recipe_legacy_rank` | `gold_constrained` | 41 | 8413 | -97.9% | +11.8% | -97.6% | +73.2% | 149,739 | 7.87 | 1.27x | +55.8% |
| Runes of Aldur | `baseline_legacy_quant_long_24h` | `gold_abundant` | 84 | 1239 | -97.5% | +29.9% | -97.2% | +42.9% | 1,999,902 | 1.49 | 1.50x | +97.7% |
| Runes of Aldur | `baseline_legacy_quant_long_24h` | `gold_constrained` | 13 | 1310 | -98.2% | -7.6% | -98.3% | +38.5% | 149,837 | -5.09 | 12.43x | +98.2% |
| Forbidden Rites | `baseline_legacy_recipe_3to1` | `gold_abundant` | 385 | 4021 | -21.3% | +695.3% | +44.6% | +76.1% | 1,999,475 | 34.77 | 0.91x | +59.1% |
| Forbidden Rites | `baseline_legacy_recipe_3to1` | `gold_constrained` | 85 | 4321 | -87.2% | +29.0% | -83.5% | +76.5% | 149,691 | 19.36 | 1.79x | +56.2% |
| Forbidden Rites | `baseline_verified_recipe_legacy_rank` | `gold_abundant` | 183 | 5631 | -71.1% | +191.8% | -61.6% | +68.8% | 1,999,896 | 9.59 | 0.83x | +44.6% |
| Forbidden Rites | `baseline_verified_recipe_legacy_rank` | `gold_constrained` | 29 | 5785 | -88.8% | +13.4% | -87.1% | +48.3% | 149,684 | 8.98 | 1.17x | +44.6% |
| Forbidden Rites | `baseline_legacy_quant_long_24h` | `gold_abundant` | 110 | 530 | -85.0% | +51.7% | -83.2% | +51.8% | 1,999,852 | 2.59 | 1.43x | +94.5% |
| Forbidden Rites | `baseline_legacy_quant_long_24h` | `gold_constrained` | 23 | 622 | -90.9% | -7.6% | -92.1% | +39.1% | 149,841 | -5.10 | 2.31x | +96.0% |

## 3. Method #25: 0h / 1h / 2h / 3h Latency Decay Curve (`gold_abundant`, Mean Trade ROI & Real Basket ROI)

| Season | Strategy | 0h Obs Mean ROI | 1h Lag Mean ROI | 2h Lag Mean ROI | 3h Lag Mean ROI | 0h Real ROI | 1h Real ROI | 2h Real ROI | 3h Real ROI |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Dawn of the Hunt | `baseline_legacy_recipe_3to1` | +249.4% | +88.9% | +89.9% | +89.2% | -92.0% | -94.1% | -94.0% | -94.0% |
| Dawn of the Hunt | `baseline_verified_recipe_legacy_rank` | +63.1% | +7.0% | +5.5% | +5.3% | -97.6% | -98.5% | -98.5% | -98.5% |
| Dawn of the Hunt | `baseline_legacy_quant_long_24h` | -3.5% | -4.8% | -7.8% | -2.5% | -98.9% | -98.9% | -99.1% | -99.0% |
| Rise of the Abyssal | `baseline_legacy_recipe_3to1` | +109.2% | +27.2% | +25.7% | +24.9% | -75.9% | -86.0% | -86.6% | -86.8% |
| Rise of the Abyssal | `baseline_verified_recipe_legacy_rank` | +44.0% | +8.0% | +7.2% | +5.9% | -89.2% | -93.7% | -93.6% | -93.8% |
| Rise of the Abyssal | `baseline_legacy_quant_long_24h` | +13.7% | +2.6% | +1.0% | +0.9% | -93.3% | -95.3% | -95.6% | -96.3% |
| Fate of the Vaal | `baseline_legacy_recipe_3to1` | +183.4% | +64.6% | +65.7% | +64.8% | +116.1% | +77.5% | +78.0% | +77.8% |
| Fate of the Vaal | `baseline_verified_recipe_legacy_rank` | +26.7% | +2.9% | +1.3% | +0.5% | -40.5% | -64.7% | -66.1% | -66.9% |
| Fate of the Vaal | `baseline_legacy_quant_long_24h` | +47.2% | -0.3% | -2.8% | -2.3% | +6.8% | -72.6% | -94.8% | -75.4% |
| Runes of Aldur | `baseline_legacy_recipe_3to1` | +153.2% | +38.4% | +43.6% | +43.3% | -87.8% | -93.7% | -93.8% | -93.2% |
| Runes of Aldur | `baseline_verified_recipe_legacy_rank` | +58.1% | +9.7% | +9.5% | +9.7% | -94.4% | -96.6% | -96.5% | -96.5% |
| Runes of Aldur | `baseline_legacy_quant_long_24h` | +23.8% | +7.4% | +4.7% | +6.4% | -96.5% | -97.5% | -98.0% | -97.7% |
| Forbidden Rites | `baseline_legacy_recipe_3to1` | +190.4% | +75.2% | +71.8% | +73.0% | -0.4% | -21.3% | -17.8% | -18.8% |
| Forbidden Rites | `baseline_verified_recipe_legacy_rank` | +75.1% | +12.2% | +13.2% | +13.4% | -51.3% | -71.1% | -72.2% | -71.3% |
| Forbidden Rites | `baseline_legacy_quant_long_24h` | +5.8% | +3.3% | +5.0% | +45.2% | -100.0% | -85.0% | -89.7% | -92.0% |

## 4. Exalted Orb Gold Trap Test (`baseline_verified_recipe_legacy_rank`, `gold_constrained`)

| Season | Exit Settlement | Trades Executed | Gold Blocked | Real Basket ROI | Total Gold Spent | Ex / 10k Gold |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Dawn of the Hunt | `exalted` | 74 | 9462 | -98.7% | 149,506 | 0.32 |
| Dawn of the Hunt | `chaos` | 76 | 9460 | -98.7% | 149,906 | 0.18 |
| Dawn of the Hunt | `divine` | 72 | 9464 | -98.7% | 149,942 | 0.47 |
| Rise of the Abyssal | `exalted` | 42 | 6666 | -95.5% | 149,931 | 7.79 |
| Rise of the Abyssal | `chaos` | 43 | 6665 | -95.5% | 149,927 | 7.61 |
| Rise of the Abyssal | `divine` | 53 | 6655 | -94.9% | 149,883 | 16.87 |
| Fate of the Vaal | `exalted` | 38 | 9625 | -76.8% | 149,964 | 0.65 |
| Fate of the Vaal | `chaos` | 39 | 9624 | -76.6% | 149,825 | 1.01 |
| Fate of the Vaal | `divine` | 43 | 9620 | -75.5% | 149,799 | 4.29 |
| Runes of Aldur | `exalted` | 41 | 8413 | -97.9% | 149,739 | 7.87 |
| Runes of Aldur | `chaos` | 43 | 8411 | -97.8% | 149,931 | 8.51 |
| Runes of Aldur | `divine` | 50 | 8404 | -97.8% | 149,977 | 10.29 |
| Forbidden Rites | `exalted` | 29 | 5785 | -88.8% | 149,684 | 8.98 |
| Forbidden Rites | `chaos` | 52 | 5762 | -88.1% | 149,873 | 13.32 |
| Forbidden Rites | `divine` | 54 | 5760 | -87.9% | 149,824 | 14.65 |
