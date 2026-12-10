# Phase 1 Report: Method #4 Huber FX Valuation & S1b_clean Baseline Lock

- Generated UTC: `2026-12-10T01:06:36.245041+00:00`

## 1. Method #4: Multi-Currency Exchange Network Huber Log-Fit & Low-Gold FX Routing

### Network: `forbidden-rites-peak-20260908` (563 connected nodes, 1355 pairs)
- Huber Fair Prices: `Divine = 173.976 Ex`, `Chaos = 12.437 Ex`
- Direct vs Network Fair Deviation: `{'divine': 9.825, 'chaos': 10.03}`

**Top Leave-One-Edge-Out Mispriced / Anomalous Edges:**

| Pair | Obs Rate | Fitted Rate | Full Resid | LOO Resid | Volume (Ex) |
| --- | ---: | ---: | ---: | ---: | ---: |
| `Warding Rune of Equinox -> Exalted Orb` | 9.263 | 4081 | -99.77% | -99.77% | 176 |
| `Ire of Aldur -> Exalted Orb` | 3.143 | 682.3 | -99.54% | -99.55% | 66 |
| `Exalted Orb -> Thane Girt's Rune of Wildness` | 0.38 | 0.002248 | +16806.78% | +16986.50% | 50 |
| `Essence of Opulence -> Exalted Orb` | 9.353 | 1212 | -99.23% | -99.25% | 159 |
| `Fenumus' Rune of Draining -> Exalted Orb` | 2.773 | 257.4 | -98.92% | -98.94% | 61 |
| `Ancient Rune of Splinters -> Exalted Orb` | 3.455 | 275.3 | -98.75% | -98.79% | 114 |
| `Einhar's Beastrite -> Exalted Orb` | 1 | 69.23 | -98.56% | -98.59% | 10 |
| `Omen of Refreshment -> Exalted Orb` | 0.57 | 32.8 | -98.26% | -98.79% | 114 |

**Low-Gold FX Hub Routing Comparisons (`lambda = 0.001 Ex/Gold`):**

| Conversion Query | Best Path | Best Gold | Best Friction (Ex) | Worst Path | Worst Gold | Gold Saved |
| --- | --- | ---: | ---: | --- | ---: | ---: |
| `2x concentrated-liquid-isolation -> concentrated-liquid-suffering` | `concentrated-liquid-isolation -> chaos -> concentrated-liquid-suffering` | 16,718 | 38.15 | `concentrated-liquid-isolation -> divine -> concentrated-liquid-suffering` | 4,287 | -12,431 |
| `3x breachstone -> breach-splinter` | `breachstone -> divine -> breach-splinter` | 33,087 | 33.09 | `breachstone -> exalted -> breach-splinter` | 77,918 | 44,831 |
| `2x omen-of-light -> divine` | `omen-of-light -> divine` | 2,929 | 7.34 | `omen-of-light -> exalted -> divine` | 105,911 | 102,982 |
| `5x divine -> chaos` | `divine -> chaos` | 14,272 | 14.27 | `divine -> exalted -> chaos` | 127,892 | 113,620 |
| `2x simulacrum -> exalted` | `simulacrum -> exalted` | 84,785 | 84.78 | `simulacrum -> chaos -> exalted` | 95,669 | 10,884 |

### Network: `standard` (393 connected nodes, 519 pairs)
- Huber Fair Prices: `Divine = 624.286 Ex`, `Chaos = 145.523 Ex`
- Direct vs Network Fair Deviation: `{'divine': 119.569, 'chaos': -1.973}`

**Top Leave-One-Edge-Out Mispriced / Anomalous Edges:**

| Pair | Obs Rate | Fitted Rate | Full Resid | LOO Resid | Volume (Ex) |
| --- | ---: | ---: | ---: | ---: | ---: |
| `Exalted Orb -> Omen of Sinistral Necromancy` | 0.9091 | 0.001354 | +67050.22% | +56489.03% | 11 |
| `Greater Storm Rune -> Exalted Orb` | 1 | 618.9 | -99.84% | -99.84% | 16 |
| `Uncut Spirit Gem (Level 16) -> Exalted Orb` | 5 | 2497 | -99.80% | -99.80% | 15 |
| `Greater Vision Rune -> Exalted Orb` | 1 | 465.1 | -99.79% | -99.79% | 11 |
| `Rune of Accumulation -> Exalted Orb` | 10 | 3119 | -99.68% | -99.68% | 10 |
| `Uncut Spirit Gem (Level 18) -> Exalted Orb` | 0.2317 | 70.95 | -99.67% | -99.67% | 19 |
| `Uncut Support Gem (Level 3) -> Exalted Orb` | 0.3182 | 62.35 | -99.49% | -99.49% | 14 |
| `Esh's Catalyst -> Exalted Orb` | 2 | 256.3 | -99.22% | -99.22% | 10 |

**Low-Gold FX Hub Routing Comparisons (`lambda = 0.001 Ex/Gold`):**

| Conversion Query | Best Path | Best Gold | Best Friction (Ex) | Worst Path | Worst Gold | Gold Saved |
| --- | --- | ---: | ---: | --- | ---: | ---: |
| `1x omen-of-light -> omen-of-whittling` | `omen-of-light -> divine -> omen-of-whittling` | 30,757 | 353.05 | `omen-of-light -> divine -> omen-of-whittling` | 30,757 | 0 |
| `1x mirror -> chaos` | `mirror -> divine -> chaos` | 17,318,244 | 291200.43 | `mirror -> divine -> chaos` | 17,318,244 | 0 |
| `5x divine -> chaos` | `divine -> chaos` | 4,216 | 58.42 | `divine -> exalted -> chaos` | 827,844 | 823,628 |

## 2. S1b_clean Baseline Lock (5-Season Ablation: Stripping Thin Runes + Adding Method #22 MAD Guard)

| Gold Scenario | Variant | Mean Real Basket ROI | Median Real Basket ROI | Real Gain / 100k Gold | Mean Win Rate | Mean MaxDD (Real) | 5-Season Trades |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `mapping_50k_per_day` | `S1b_all_42_recipes` | +502.9% | +313.9% | +68.03 | +78.8% | +10.8% | 26,966 |
| `mapping_50k_per_day` | `S1b_clean_12_no_runes` | +779.6% | +421.6% | +104.41 | +81.7% | +4.5% | 27,029 |
| `mapping_50k_per_day` | `S1b_clean_plus_mad22` | +768.0% | +448.8% | +104.47 | +82.5% | +4.6% | 26,181 |
| `zero_income_2m` | `S1b_all_42_recipes` | +67.3% | +32.5% | +33.81 | +89.0% | +0.9% | 7,305 |
| `zero_income_2m` | `S1b_clean_12_no_runes` | +67.4% | +32.6% | +33.87 | +88.1% | +0.9% | 6,623 |
| `zero_income_2m` | `S1b_clean_plus_mad22` | +67.7% | +35.3% | +34.02 | +88.3% | +1.0% | 6,531 |

### Per-Season Detail (`mapping_50k_per_day`)

| Season | Variant | Trades | Real Basket ROI | Real Gain / 100k Gold | Win Rate | MaxDD (Real) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Dawn of the Hunt | `S1b_all_42_recipes` | 6011 | +85.1% | +11.63 | +81.6% | +1.9% |
| Dawn of the Hunt | `S1b_clean_12_no_runes` | 5783 | +92.2% | +12.59 | +82.3% | +1.3% |
| Dawn of the Hunt | `S1b_clean_plus_mad22` | 5622 | +90.8% | +12.40 | +82.1% | +1.5% |
| Rise of the Abyssal | `S1b_all_42_recipes` | 5018 | +137.0% | +26.45 | +91.8% | +6.2% |
| Rise of the Abyssal | `S1b_clean_12_no_runes` | 5043 | +217.4% | +41.95 | +94.0% | +1.7% |
| Rise of the Abyssal | `S1b_clean_plus_mad22` | 4993 | +210.5% | +40.62 | +93.5% | +1.7% |
| Fate of the Vaal | `S1b_all_42_recipes` | 6750 | +1605.1% | +192.56 | +74.5% | +17.3% |
| Fate of the Vaal | `S1b_clean_12_no_runes` | 6749 | +2657.8% | +318.85 | +77.3% | +4.4% |
| Fate of the Vaal | `S1b_clean_plus_mad22` | 6654 | +2510.1% | +301.10 | +77.7% | +6.8% |
| Runes of Aldur | `S1b_all_42_recipes` | 6092 | +313.9% | +32.29 | +76.7% | +17.9% |
| Runes of Aldur | `S1b_clean_12_no_runes` | 6397 | +421.6% | +43.37 | +80.8% | +11.1% |
| Runes of Aldur | `S1b_clean_plus_mad22` | 6015 | +448.8% | +48.39 | +82.0% | +9.7% |
| Forbidden Rites | `S1b_all_42_recipes` | 3095 | +373.4% | +77.22 | +69.4% | +10.4% |
| Forbidden Rites | `S1b_clean_12_no_runes` | 3057 | +509.2% | +105.27 | +74.4% | +3.9% |
| Forbidden Rites | `S1b_clean_plus_mad22` | 2897 | +579.9% | +119.87 | +77.1% | +3.2% |
