# Stage 2 Ablation Study Report (Slow Pairs #5/#8/#9/#10 + XS Reversion #6 + Black-Swan Risk #22/#23/#24)

- Generated UTC: `2026-12-10T00:03:42.669061+00:00`
- Gold Fee Schedule: `poe2-0.5.5-v1` (receive-side per-unit, no refund on cancel)
- Clock: Strictly causal `<= B_{t-1}` signals -> `B_{t+1}` execution with directional slippage & basket reserve across 5 seasons.

## 1. Cross-Season Ablation Summary (5-Season Mean / Median)

| Gold Scenario | Variant | Mean Real ROI | Median Real ROI | Mean Calmar | Mean Sharpe | Gain / 100k Gold | Mean Win Rate | Mean MaxDD | 5-Season Trades | Gold Spent | Stops / CUSUM / AnomSkips / OUSkips |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `mapping_50k_per_day` | `S1b_champion_recipe_ref` | +502.9% | +313.9% | 42.73 | 0.00 | +68.03 | +78.8% | +10.8% | 26,966 | 35,395,740 | `0 / 0 / 0 / 0` |
| `mapping_50k_per_day` | `S2a_pairs_raw_no_guard` | -92.1% | -93.2% | -0.99 | -2.36 | -37.84 | +27.6% | +92.8% | 3,863 | 16,836,962 | `0 / 0 / 0 / 0` |
| `mapping_50k_per_day` | `S2b_pairs_full_8_9_10_22_23_24` | -10.9% | -11.6% | -0.78 | -1.78 | -24.21 | +24.4% | +12.5% | 235 | 2,532,206 | `0 / 136 / 551 / 125` |
| `mapping_50k_per_day` | `S2c_xs_reversion_raw` | -76.8% | -74.6% | -0.85 | 0.70 | -16.25 | +43.9% | +90.7% | 5,004 | 25,103,145 | `0 / 0 / 0 / 0` |
| `mapping_50k_per_day` | `S2d_xs_reversion_guarded` | -67.6% | -68.2% | -0.89 | -0.33 | -14.96 | +43.4% | +76.0% | 5,595 | 25,354,570 | `655 / 0 / 3212 / 0` |
| `zero_income_2m` | `S1b_champion_recipe_ref` | +67.3% | +32.5% | 42.76 | 0.00 | +33.81 | +89.0% | +0.9% | 7,305 | 9,952,996 | `0 / 0 / 0 / 0` |
| `zero_income_2m` | `S2a_pairs_raw_no_guard` | -48.6% | -43.5% | -0.82 | -1.65 | -32.85 | +30.5% | +55.1% | 1,528 | 8,973,111 | `0 / 0 / 0 / 0` |
| `zero_income_2m` | `S2b_pairs_full_8_9_10_22_23_24` | -10.9% | -11.6% | -0.78 | -1.78 | -24.21 | +24.4% | +12.5% | 235 | 2,532,206 | `0 / 136 / 551 / 125` |
| `zero_income_2m` | `S2c_xs_reversion_raw` | -26.6% | -31.8% | -0.41 | -0.43 | -13.33 | +44.0% | +46.0% | 1,699 | 9,963,168 | `0 / 0 / 0 / 0` |
| `zero_income_2m` | `S2d_xs_reversion_guarded` | -19.6% | -30.1% | -0.34 | -0.48 | -9.84 | +44.3% | +34.2% | 1,735 | 9,956,743 | `116 / 0 / 3261 / 0` |

## 2. Per-Season Breakdown — `mapping_50k_per_day`

| Season | Variant | Trades | Real Basket ROI | Calmar | Gain / 100k Gold | Win Rate | Mean Trade ROI | P10 Trade ROI | MaxDD | Gold Spent |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Dawn of the Hunt | `S1b_champion_recipe_ref` | 6011 | +85.1% | 45.77 | +11.63 | +81.6% | +9.7% | +0.0% | +1.9% | 7,323,308 |
| Dawn of the Hunt | `S2a_pairs_raw_no_guard` | 1115 | -96.0% | -1.00 | -16.13 | +27.2% | -4.4% | -19.5% | +96.1% | 5,948,221 |
| Dawn of the Hunt | `S2b_pairs_full_8_9_10_22_23_24` | 63 | -16.7% | -0.99 | -16.33 | +23.8% | -2.4% | -14.7% | +17.0% | 1,024,814 |
| Dawn of the Hunt | `S2c_xs_reversion_raw` | 709 | -61.3% | -0.85 | -8.60 | +42.3% | +18.6% | -48.4% | +72.2% | 7,122,325 |
| Dawn of the Hunt | `S2d_xs_reversion_guarded` | 723 | -60.4% | -0.96 | -8.79 | +42.3% | +28.4% | -49.5% | +62.9% | 6,878,250 |
| Rise of the Abyssal | `S1b_champion_recipe_ref` | 5018 | +137.0% | 22.00 | +26.45 | +91.8% | +32.6% | +0.0% | +6.2% | 5,181,215 |
| Rise of the Abyssal | `S2a_pairs_raw_no_guard` | 725 | -93.2% | -0.99 | -23.85 | +28.3% | -4.1% | -24.4% | +94.6% | 3,908,641 |
| Rise of the Abyssal | `S2b_pairs_full_8_9_10_22_23_24` | 45 | -10.6% | -0.86 | -14.27 | +28.9% | -2.4% | -14.3% | +12.3% | 740,232 |
| Rise of the Abyssal | `S2c_xs_reversion_raw` | 762 | -74.6% | -0.89 | -15.23 | +44.4% | +62.0% | -60.6% | +83.6% | 4,895,904 |
| Rise of the Abyssal | `S2d_xs_reversion_guarded` | 807 | -51.5% | -0.84 | -10.96 | +44.0% | +61.2% | -60.6% | +61.6% | 4,699,057 |
| Fate of the Vaal | `S1b_champion_recipe_ref` | 6750 | +1605.1% | 92.57 | +192.56 | +74.5% | +24.4% | +0.0% | +17.3% | 8,335,732 |
| Fate of the Vaal | `S2a_pairs_raw_no_guard` | 750 | -88.1% | -1.00 | -26.02 | +32.5% | -3.1% | -21.4% | +88.4% | 3,387,379 |
| Fate of the Vaal | `S2b_pairs_full_8_9_10_22_23_24` | 49 | -11.6% | -0.90 | -35.35 | +22.4% | -1.7% | -11.6% | +12.8% | 326,872 |
| Fate of the Vaal | `S2c_xs_reversion_raw` | 1079 | -99.6% | -1.00 | -25.07 | +43.2% | +119.0% | -64.8% | +99.8% | 3,970,739 |
| Fate of the Vaal | `S2d_xs_reversion_guarded` | 1454 | -83.2% | -0.88 | -19.43 | +42.4% | +89.5% | -62.5% | +94.7% | 4,284,408 |
| Runes of Aldur | `S1b_champion_recipe_ref` | 6092 | +313.9% | 17.55 | +32.29 | +76.7% | +23.0% | +0.0% | +17.9% | 9,719,491 |
| Runes of Aldur | `S2a_pairs_raw_no_guard` | 736 | -96.2% | -0.99 | -37.29 | +26.5% | -3.7% | -24.3% | +96.7% | 2,580,868 |
| Runes of Aldur | `S2b_pairs_full_8_9_10_22_23_24` | 59 | -14.8% | -0.91 | -38.40 | +20.3% | -3.2% | -18.7% | +16.2% | 384,863 |
| Runes of Aldur | `S2c_xs_reversion_raw` | 1573 | -99.7% | -1.00 | -16.48 | +44.2% | +59.9% | -61.4% | +99.8% | 6,048,115 |
| Runes of Aldur | `S2d_xs_reversion_guarded` | 1704 | -68.2% | -0.88 | -10.45 | +43.5% | +52.1% | -62.2% | +77.2% | 6,526,473 |
| Forbidden Rites | `S1b_champion_recipe_ref` | 3095 | +373.4% | 35.74 | +77.22 | +69.4% | +22.8% | +0.0% | +10.4% | 4,835,994 |
| Forbidden Rites | `S2a_pairs_raw_no_guard` | 537 | -86.9% | -0.98 | -85.91 | +23.3% | -4.1% | -19.6% | +88.2% | 1,011,853 |
| Forbidden Rites | `S2b_pairs_full_8_9_10_22_23_24` | 19 | -0.9% | -0.23 | -16.69 | +26.3% | -1.9% | -11.2% | +4.0% | 55,425 |
| Forbidden Rites | `S2c_xs_reversion_raw` | 881 | -48.7% | -0.51 | -15.88 | +45.6% | +52.8% | -69.4% | +98.2% | 3,066,062 |
| Forbidden Rites | `S2d_xs_reversion_guarded` | 907 | -74.7% | -0.89 | -25.18 | +44.9% | +57.8% | -68.5% | +83.7% | 2,966,382 |

## 2. Per-Season Breakdown — `zero_income_2m`

| Season | Variant | Trades | Real Basket ROI | Calmar | Gain / 100k Gold | Win Rate | Mean Trade ROI | P10 Trade ROI | MaxDD | Gold Spent |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Dawn of the Hunt | `S1b_champion_recipe_ref` | 1526 | +11.3% | 10.37 | +5.68 | +86.4% | +6.2% | +0.0% | +1.1% | 1,989,694 |
| Dawn of the Hunt | `S2a_pairs_raw_no_guard` | 249 | -36.2% | -0.94 | -18.18 | +26.9% | -4.0% | -17.3% | +38.4% | 1,990,065 |
| Dawn of the Hunt | `S2b_pairs_full_8_9_10_22_23_24` | 63 | -16.7% | -0.99 | -16.33 | +23.8% | -2.4% | -14.7% | +17.0% | 1,024,814 |
| Dawn of the Hunt | `S2c_xs_reversion_raw` | 209 | -36.5% | -0.90 | -18.34 | +39.7% | -4.2% | -25.1% | +40.4% | 1,989,855 |
| Dawn of the Hunt | `S2d_xs_reversion_guarded` | 205 | -30.1% | -0.86 | -15.14 | +40.0% | -3.7% | -24.4% | +35.1% | 1,991,257 |
| Rise of the Abyssal | `S1b_champion_recipe_ref` | 2865 | +32.5% | 32.45 | +16.31 | +96.2% | +22.7% | +0.0% | +0.1% | 1,990,009 |
| Rise of the Abyssal | `S2a_pairs_raw_no_guard` | 215 | -8.2% | -0.24 | -4.11 | +35.8% | +1.0% | -20.2% | +33.7% | 1,990,247 |
| Rise of the Abyssal | `S2b_pairs_full_8_9_10_22_23_24` | 45 | -10.6% | -0.86 | -14.27 | +28.9% | -2.4% | -14.3% | +12.3% | 740,232 |
| Rise of the Abyssal | `S2c_xs_reversion_raw` | 326 | -31.8% | -0.80 | -15.96 | +46.3% | +16.1% | -43.9% | +39.9% | 1,990,111 |
| Rise of the Abyssal | `S2d_xs_reversion_guarded` | 296 | -8.8% | -0.27 | -4.43 | +44.9% | +11.5% | -39.9% | +32.6% | 1,990,630 |
| Fate of the Vaal | `S1b_champion_recipe_ref` | 2124 | +38.2% | 38.19 | +19.19 | +81.8% | +4.5% | +0.0% | +0.8% | 1,989,806 |
| Fate of the Vaal | `S2a_pairs_raw_no_guard` | 386 | -68.1% | -0.97 | -34.21 | +37.6% | -3.0% | -27.3% | +69.8% | 1,990,017 |
| Fate of the Vaal | `S2b_pairs_full_8_9_10_22_23_24` | 49 | -11.6% | -0.90 | -35.35 | +22.4% | -1.7% | -11.6% | +12.8% | 326,872 |
| Fate of the Vaal | `S2c_xs_reversion_raw` | 328 | -13.4% | -0.25 | -6.74 | +42.4% | +1.1% | -55.1% | +54.2% | 1,992,894 |
| Fate of the Vaal | `S2d_xs_reversion_guarded` | 333 | -38.0% | -0.87 | -19.07 | +41.4% | +3.5% | -53.8% | +43.9% | 1,992,835 |
| Runes of Aldur | `S1b_champion_recipe_ref` | 409 | +31.4% | 31.40 | +15.75 | +94.6% | +17.1% | +0.0% | +0.6% | 1,993,466 |
| Runes of Aldur | `S2a_pairs_raw_no_guard` | 141 | -43.5% | -0.96 | -21.87 | +29.1% | -4.5% | -25.2% | +45.2% | 1,990,929 |
| Runes of Aldur | `S2b_pairs_full_8_9_10_22_23_24` | 59 | -14.8% | -0.91 | -38.40 | +20.3% | -3.2% | -18.7% | +16.2% | 384,863 |
| Runes of Aldur | `S2c_xs_reversion_raw` | 265 | +11.5% | 0.68 | +5.76 | +48.3% | +6.2% | -45.5% | +16.8% | 1,990,308 |
| Runes of Aldur | `S2d_xs_reversion_guarded` | 327 | +17.0% | 1.13 | +8.55 | +48.6% | +7.1% | -51.5% | +15.0% | 1,990,067 |
| Forbidden Rites | `S1b_champion_recipe_ref` | 381 | +223.1% | 101.41 | +112.11 | +86.1% | +20.0% | +0.0% | +2.2% | 1,990,021 |
| Forbidden Rites | `S2a_pairs_raw_no_guard` | 537 | -86.9% | -0.98 | -85.91 | +23.3% | -4.1% | -19.6% | +88.2% | 1,011,853 |
| Forbidden Rites | `S2b_pairs_full_8_9_10_22_23_24` | 19 | -0.9% | -0.23 | -16.69 | +26.3% | -1.9% | -11.2% | +4.0% | 55,425 |
| Forbidden Rites | `S2c_xs_reversion_raw` | 571 | -62.8% | -0.80 | -31.38 | +43.1% | +43.4% | -68.0% | +78.8% | 2,000,000 |
| Forbidden Rites | `S2d_xs_reversion_guarded` | 574 | -38.1% | -0.86 | -19.12 | +46.5% | +70.2% | -67.4% | +44.5% | 1,991,954 |
