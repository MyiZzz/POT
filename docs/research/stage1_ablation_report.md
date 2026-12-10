# Stage 1 Ablation Study Report (Basket Reserve + Methods #17/#18/#19 + Methods #1/#3)

- Generated UTC: `2026-12-09T16:41:41.637122+00:00`
- Gold Fee Schedule: `poe2-0.5.5-v1` (receive-side per-unit, no refund on cancel)
- Clock: Strict `B_{t-1}` observation -> `B_{t+1}` execution with directional slippage & 3-branch fills across all 5 seasons.

## 1. Cross-Season Ablation Summary (5-Season Mean / Median)

| Gold Scenario | Variant | Mean Real Basket ROI | Median Real Basket ROI | Real Gain / 100k Gold | Mean Win Rate | Mean MaxDD (Real) | 5-Season Trades | 5-Season Gold Spent |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `zero_income_150k` | `S0_baseline_verified_ex` | -91.3% | -95.6% | -609.57 | +82.2% | +64.6% | 530 | 748,994 |
| `zero_income_150k` | `S1a_basket_reserve_only` | +7.3% | +2.9% | +49.04 | +85.7% | +0.3% | 662 | 748,639 |
| `zero_income_150k` | `S1b_plus_gold_scheduler_17_18_19` | +5.7% | +2.3% | +39.71 | +81.4% | +1.1% | 752 | 712,279 |
| `zero_income_150k` | `S1c_plus_inventory_paths_1_3` | -19.5% | -18.3% | -140.55 | +85.0% | +16.6% | 1,746 | 693,687 |
| `zero_income_2m` | `S0_baseline_verified_ex` | -81.8% | -90.8% | -40.93 | +92.2% | +71.4% | 6,909 | 9,998,124 |
| `zero_income_2m` | `S1a_basket_reserve_only` | +63.4% | +37.2% | +31.70 | +92.5% | +0.4% | 8,283 | 9,997,612 |
| `zero_income_2m` | `S1b_plus_gold_scheduler_17_18_19` | +67.3% | +32.5% | +33.81 | +89.0% | +0.9% | 7,305 | 9,952,996 |
| `zero_income_2m` | `S1c_plus_inventory_paths_1_3` | +30.7% | -3.5% | +15.41 | +90.9% | +15.7% | 16,048 | 9,939,231 |
| `mapping_50k_per_day` | `S0_baseline_verified_ex` | -91.8% | -99.9% | -22.90 | +69.2% | +97.5% | 28,318 | 27,214,777 |
| `mapping_50k_per_day` | `S1a_basket_reserve_only` | +351.8% | +223.2% | +46.74 | +76.2% | +15.1% | 34,028 | 35,435,407 |
| `mapping_50k_per_day` | `S1b_plus_gold_scheduler_17_18_19` | +502.9% | +313.9% | +68.03 | +78.8% | +10.8% | 26,966 | 35,395,740 |
| `mapping_50k_per_day` | `S1c_plus_inventory_paths_1_3` | +141.1% | +56.1% | +16.87 | +77.1% | +66.9% | 55,217 | 35,332,134 |

## 2. Per-Season Breakdown — `zero_income_150k`

| Season | Variant | Trades | Real Basket ROI | Real Gain / 100k Gold | Win Rate | MaxDD (Real) | Gold Spent | Final Gold | Subpaths (S1/S2/S3/NegSub) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Dawn of the Hunt | `S0_baseline_verified_ex` | 142 | -98.7% | -658.69 | +88.7% | +42.4% | 149,822 | 178 | `0/0/142/0` |
| Dawn of the Hunt | `S1a_basket_reserve_only` | 126 | +0.1% | +0.40 | +91.3% | +0.3% | 149,802 | 198 | `0/0/126/0` |
| Dawn of the Hunt | `S1b_plus_gold_scheduler_17_18_19` | 199 | -0.5% | -3.45 | +87.9% | +0.7% | 142,290 | 7,710 | `0/0/199/0` |
| Dawn of the Hunt | `S1c_plus_inventory_paths_1_3` | 295 | -25.9% | -186.06 | +86.6% | +25.8% | 139,476 | 10,524 | `3/4/150/138` |
| Rise of the Abyssal | `S0_baseline_verified_ex` | 99 | -95.6% | -638.37 | +95.0% | +95.3% | 149,734 | 266 | `0/0/99/0` |
| Rise of the Abyssal | `S1a_basket_reserve_only` | 197 | +4.7% | +31.30 | +95.9% | +0.1% | 149,534 | 466 | `0/0/197/0` |
| Rise of the Abyssal | `S1b_plus_gold_scheduler_17_18_19` | 148 | +7.4% | +51.55 | +95.3% | +0.1% | 143,196 | 6,804 | `0/0/148/0` |
| Rise of the Abyssal | `S1c_plus_inventory_paths_1_3` | 331 | -22.1% | -159.99 | +97.7% | +17.3% | 138,163 | 11,837 | `6/1/79/245` |
| Fate of the Vaal | `S0_baseline_verified_ex` | 183 | -75.8% | -505.65 | +84.2% | +61.2% | 149,941 | 59 | `0/0/183/0` |
| Fate of the Vaal | `S1a_basket_reserve_only` | 207 | +2.9% | +19.59 | +85.0% | +0.2% | 149,829 | 171 | `0/0/207/0` |
| Fate of the Vaal | `S1b_plus_gold_scheduler_17_18_19` | 222 | +0.6% | +4.43 | +84.7% | +2.1% | 142,239 | 7,761 | `0/0/222/0` |
| Fate of the Vaal | `S1c_plus_inventory_paths_1_3` | 549 | -18.3% | -132.99 | +88.9% | +10.7% | 137,928 | 12,072 | `0/7/20/522` |
| Runes of Aldur | `S0_baseline_verified_ex` | 73 | -98.0% | -655.04 | +94.5% | +57.9% | 149,556 | 444 | `0/0/73/0` |
| Runes of Aldur | `S1a_basket_reserve_only` | 70 | +1.2% | +8.25 | +88.6% | +1.0% | 149,842 | 158 | `0/0/70/0` |
| Runes of Aldur | `S1b_plus_gold_scheduler_17_18_19` | 119 | +2.3% | +16.24 | +90.8% | +0.7% | 142,376 | 7,624 | `0/0/119/0` |
| Runes of Aldur | `S1c_plus_inventory_paths_1_3` | 324 | -16.9% | -119.84 | +87.5% | +16.9% | 141,337 | 8,663 | `1/4/43/276` |
| Forbidden Rites | `S0_baseline_verified_ex` | 33 | -88.5% | -590.08 | +48.5% | +66.3% | 149,941 | 59 | `0/0/33/0` |
| Forbidden Rites | `S1a_basket_reserve_only` | 62 | +27.8% | +185.66 | +67.7% | +0.1% | 149,632 | 368 | `0/0/62/0` |
| Forbidden Rites | `S1b_plus_gold_scheduler_17_18_19` | 64 | +18.4% | +129.78 | +48.4% | +2.2% | 142,178 | 7,822 | `0/0/64/0` |
| Forbidden Rites | `S1c_plus_inventory_paths_1_3` | 247 | -14.2% | -103.88 | +64.5% | +12.2% | 136,783 | 13,217 | `0/7/24/216` |

## 2. Per-Season Breakdown — `zero_income_2m`

| Season | Variant | Trades | Real Basket ROI | Real Gain / 100k Gold | Win Rate | MaxDD (Real) | Gold Spent | Final Gold | Subpaths (S1/S2/S3/NegSub) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Dawn of the Hunt | `S0_baseline_verified_ex` | 2417 | -98.4% | -49.23 | +96.7% | +84.9% | 1,999,770 | 230 | `0/0/2417/0` |
| Dawn of the Hunt | `S1a_basket_reserve_only` | 2761 | +6.4% | +3.20 | +97.1% | +0.7% | 1,999,563 | 437 | `0/0/2761/0` |
| Dawn of the Hunt | `S1b_plus_gold_scheduler_17_18_19` | 1526 | +11.3% | +5.68 | +86.4% | +1.1% | 1,989,694 | 10,306 | `0/0/1526/0` |
| Dawn of the Hunt | `S1c_plus_inventory_paths_1_3` | 2876 | -13.4% | -6.74 | +90.0% | +11.8% | 1,986,883 | 13,117 | `116/149/1872/739` |
| Rise of the Abyssal | `S0_baseline_verified_ex` | 2872 | -90.8% | -45.42 | +98.9% | +90.1% | 1,999,694 | 306 | `0/0/2872/0` |
| Rise of the Abyssal | `S1a_basket_reserve_only` | 2984 | +21.3% | +10.63 | +99.0% | +0.1% | 1,999,512 | 488 | `0/0/2984/0` |
| Rise of the Abyssal | `S1b_plus_gold_scheduler_17_18_19` | 2865 | +32.5% | +16.31 | +96.2% | +0.1% | 1,990,009 | 9,991 | `0/0/2865/0` |
| Rise of the Abyssal | `S1c_plus_inventory_paths_1_3` | 5933 | -36.2% | -18.25 | +98.1% | +31.5% | 1,985,192 | 14,808 | `9/127/1743/4054` |
| Fate of the Vaal | `S0_baseline_verified_ex` | 1200 | -56.2% | -28.12 | +78.5% | +81.3% | 1,999,478 | 522 | `0/0/1200/0` |
| Fate of the Vaal | `S1a_basket_reserve_only` | 1948 | +83.6% | +41.82 | +76.2% | +1.0% | 1,999,482 | 518 | `0/0/1948/0` |
| Fate of the Vaal | `S1b_plus_gold_scheduler_17_18_19` | 2124 | +38.2% | +19.19 | +81.8% | +0.8% | 1,989,806 | 10,194 | `0/0/2124/0` |
| Fate of the Vaal | `S1c_plus_inventory_paths_1_3` | 5727 | +37.0% | +18.64 | +77.7% | +15.5% | 1,987,797 | 12,203 | `108/64/775/4780` |
| Runes of Aldur | `S0_baseline_verified_ex` | 270 | -96.2% | -48.11 | +97.8% | +57.9% | 1,999,461 | 539 | `0/0/270/0` |
| Runes of Aldur | `S1a_basket_reserve_only` | 276 | +37.2% | +18.60 | +97.8% | +0.4% | 1,999,586 | 414 | `0/0/276/0` |
| Runes of Aldur | `S1b_plus_gold_scheduler_17_18_19` | 409 | +31.4% | +15.75 | +94.6% | +0.6% | 1,993,466 | 6,534 | `0/0/409/0` |
| Runes of Aldur | `S1c_plus_inventory_paths_1_3` | 801 | -3.5% | -1.77 | +95.6% | +17.4% | 1,989,213 | 10,787 | `1/20/251/529` |
| Forbidden Rites | `S0_baseline_verified_ex` | 150 | -67.5% | -33.75 | +89.3% | +43.0% | 1,999,721 | 279 | `0/0/150/0` |
| Forbidden Rites | `S1a_basket_reserve_only` | 314 | +168.5% | +84.25 | +92.4% | +0.1% | 1,999,469 | 531 | `0/0/314/0` |
| Forbidden Rites | `S1b_plus_gold_scheduler_17_18_19` | 381 | +223.1% | +112.11 | +86.1% | +2.2% | 1,990,021 | 9,979 | `0/0/381/0` |
| Forbidden Rites | `S1c_plus_inventory_paths_1_3` | 711 | +169.5% | +85.18 | +93.3% | +2.1% | 1,990,146 | 9,854 | `0/22/260/429` |

## 2. Per-Season Breakdown — `mapping_50k_per_day`

| Season | Variant | Trades | Real Basket ROI | Real Gain / 100k Gold | Win Rate | MaxDD (Real) | Gold Spent | Final Gold | Subpaths (S1/S2/S3/NegSub) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Dawn of the Hunt | `S0_baseline_verified_ex` | 9063 | -91.1% | -12.43 | +90.8% | +97.2% | 7,327,179 | 10,321 | `0/0/9063/0` |
| Dawn of the Hunt | `S1a_basket_reserve_only` | 8908 | +24.3% | +3.32 | +91.8% | +2.2% | 7,329,172 | 8,328 | `0/0/8908/0` |
| Dawn of the Hunt | `S1b_plus_gold_scheduler_17_18_19` | 6011 | +85.1% | +11.63 | +81.6% | +1.9% | 7,323,308 | 14,192 | `0/0/6011/0` |
| Dawn of the Hunt | `S1c_plus_inventory_paths_1_3` | 13266 | +66.1% | +9.03 | +82.2% | +19.2% | 7,318,994 | 18,506 | `2340/624/1777/8525` |
| Rise of the Abyssal | `S0_baseline_verified_ex` | 5945 | -68.3% | -13.16 | +93.0% | +90.4% | 5,185,834 | 5,832 | `0/0/5945/0` |
| Rise of the Abyssal | `S1a_basket_reserve_only` | 6128 | +81.7% | +15.74 | +96.0% | +4.5% | 5,188,579 | 3,088 | `0/0/6128/0` |
| Rise of the Abyssal | `S1b_plus_gold_scheduler_17_18_19` | 5018 | +137.0% | +26.45 | +91.8% | +6.2% | 5,181,215 | 10,452 | `0/0/5018/0` |
| Rise of the Abyssal | `S1c_plus_inventory_paths_1_3` | 10718 | -87.1% | -16.82 | +89.3% | +99.1% | 5,174,940 | 16,727 | `252/230/1883/8353` |
| Fate of the Vaal | `S0_baseline_verified_ex` | 6714 | -99.9% | -12.35 | +59.1% | +99.8% | 8,088,491 | 259,425 | `0/0/6714/0` |
| Fate of the Vaal | `S1a_basket_reserve_only` | 8344 | +1195.6% | +143.28 | +67.6% | +12.6% | 8,343,990 | 3,927 | `0/0/8344/0` |
| Fate of the Vaal | `S1b_plus_gold_scheduler_17_18_19` | 6750 | +1605.1% | +192.56 | +74.5% | +17.3% | 8,335,732 | 12,184 | `0/0/6750/0` |
| Fate of the Vaal | `S1c_plus_inventory_paths_1_3` | 11909 | +651.9% | +78.62 | +74.4% | +98.9% | 8,292,241 | 55,675 | `813/96/2821/8179` |
| Runes of Aldur | `S0_baseline_verified_ex` | 4964 | -100.0% | -20.74 | +55.7% | +100.0% | 4,821,376 | 4,922,374 | `0/0/4964/0` |
| Runes of Aldur | `S1a_basket_reserve_only` | 6836 | +223.2% | +22.94 | +68.0% | +17.9% | 9,730,111 | 13,639 | `0/0/6836/0` |
| Runes of Aldur | `S1b_plus_gold_scheduler_17_18_19` | 6092 | +313.9% | +32.29 | +76.7% | +17.9% | 9,719,491 | 24,259 | `0/0/6092/0` |
| Runes of Aldur | `S1c_plus_inventory_paths_1_3` | 12966 | +18.2% | +1.88 | +72.3% | +58.4% | 9,721,747 | 22,003 | `629/130/1375/10832` |
| Forbidden Rites | `S0_baseline_verified_ex` | 1632 | -100.0% | -55.80 | +47.2% | +100.0% | 1,791,897 | 3,056,020 | `0/0/1632/0` |
| Forbidden Rites | `S1a_basket_reserve_only` | 3812 | +234.4% | +48.40 | +57.9% | +38.0% | 4,843,555 | 4,362 | `0/0/3812/0` |
| Forbidden Rites | `S1b_plus_gold_scheduler_17_18_19` | 3095 | +373.4% | +77.22 | +69.4% | +10.4% | 4,835,994 | 11,923 | `0/0/3095/0` |
| Forbidden Rites | `S1c_plus_inventory_paths_1_3` | 6358 | +56.1% | +11.63 | +67.4% | +58.9% | 4,824,212 | 23,705 | `223/77/528/5530` |
