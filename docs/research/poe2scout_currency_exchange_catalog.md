# PoE2Scout Currency Exchange 全目录收录与数据盘点

- Generated UTC: `2026-12-10T00:49:12.999280+00:00`
- 覆盖范围：poe2scout 通货互换全部 **17 大目录**、**661 种唯一可互换通货/物品**
- 覆盖赛季（1H 小时级价量）：5 个完整历史软核赛季 + `Standard`（合计 **8,008,958** 小时行）
- 双边互换对快照（`exchange_pairs_snapshot.parquet`）：合计 **2,366** 条无向双边对（含 `Forbidden Rites` 旺季 **1,457** 对 + 6 服实时最新双边对，含 `ValueTraded`/`VolumeTraded`/`HighestStock`/`StockValue`）
- 上游 API 边界核实：`poe2scout` 源码中虽存在 `/Currencies/Pairs/{id1}/{id2}/History` 路由，但线上实测所有 12 个服均返回空数组 `[]`；因此历史多赛季全目录 1H 价量来自 `Items/{itemId}/History`，真实双边盘口互换历史依赖本地 Docker 每小时持续沉淀（`npm run collector:local:up`）或官方 GGG `service:cxapi`。

## 1. 17 大通货互换目录总览

| 目录 ID (`api_id`) | 官网目录名 (`Label`) | 收录物品数 | 6服累计 1H 行数 | 连通 Divine 对 | 连通 Chaos 对 | 连通 Exalted 对 | 流动性分层 (`S/A/B/C/D`) | 代表性核心高流动性通货 (Top 3) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| `runes` | Runes | 143 | 1,198,720 | 84 | 81 | 128 | `0/27/30/44/42` | Aldur's Legacy (362413.6Ex), Perfect Iron Rune (1832.2Ex), Perfect Mind Rune (1846.0Ex) |
| `ritual` | Ritual Omens | 55 | 880,860 | 48 | 46 | 49 | `0/30/11/12/2` | Omen of Whittling (8638.6Ex), Omen of Light (5736.8Ex), Omen of Sinistral Annulment (11255.1Ex) |
| `essences` | Essences | 82 | 872,005 | 23 | 34 | 74 | `0/6/13/25/38` | Essence of Horror (3003.2Ex), Essence of the Abyss (155.0Ex), Essence of Hysteria (719.8Ex) |
| `currency` | Currency | 38 | 851,112 | 34 | 33 | 36 | `3/20/7/3/5` | Divine Orb (754.4Ex), Mirror of Kalandra (1853021.0Ex), Chaos Orb (47.8Ex) |
| `lineagesupportgems` | Lineage Support Gems | 75 | 762,143 | 69 | 50 | 57 | `0/26/22/18/9` | Atziri's Communion (274974.9Ex), Garukhan's Resolve (111264.1Ex), Rakiata's Flow (53244.6Ex) |
| `uncutgems` | Uncut Gems | 42 | 598,978 | 33 | 40 | 42 | `0/8/23/11/0` | Uncut Spirit Gem (Level 20) (5013.6Ex), Uncut Skill Gem (Level 20) (1534.7Ex), Uncut Support Gem (Level 5) (7.6Ex) |
| `ultimatum` | Soul Cores | 30 | 527,960 | 27 | 22 | 30 | `0/6/14/10/0` | Soul Core of Jiquani (925.1Ex), Soul Core of Citaqualotl (114.8Ex), Soul Core of Tacati (128.5Ex) |
| `breach` | Breach | 26 | 417,130 | 26 | 23 | 26 | `0/20/6/0/0` | Refined Sibilant Catalyst (7570.1Ex), Refined Reaver Catalyst (3451.0Ex), Sibilant Catalyst (85.8Ex) |
| `fragments` | Fragments | 21 | 391,117 | 17 | 16 | 16 | `0/21/0/0/0` | Primary Calamity Fragment (2732.3Ex), Tertiary Calamity Fragment (1902.9Ex), Secondary Calamity Fragment (2318.1Ex) |
| `delirium` | Delirium | 26 | 345,689 | 23 | 22 | 26 | `0/6/9/6/5` | Potent Liquid Ferocity (4776.5Ex), Potent Liquid Contempt (1834.4Ex), Ancient Potent Liquid Contempt (8253.2Ex) |
| `idol` | Idols | 17 | 281,882 | 15 | 16 | 17 | `0/3/3/9/2` | Idol of Sirrius (1140.4Ex), Fox Idol (573.5Ex), Rabbit Idol (451.6Ex) |
| `expedition` | Expedition Coinage & Artifacts | 37 | 244,135 | 20 | 22 | 25 | `0/12/15/10/0` | Aldur's Saga (395888.2Ex), Carved Majesty (235973.5Ex), Perfect Flux (23582.5Ex) |
| `abyss` | Abyssal Bones | 16 | 228,975 | 16 | 15 | 15 | `0/10/3/3/0` | Ancient Jawbone (4663.6Ex), Ancient Collarbone (7006.3Ex), Ancient Rib (2129.9Ex) |
| `verisium` | Verisium | 24 | 148,654 | 17 | 19 | 24 | `0/4/15/5/0` | Celestial Alloy (984.7Ex), Liquid Verisium (38.2Ex), Sovereign Alloy (185.8Ex) |
| `incursion` | Incursion | 12 | 118,107 | 10 | 8 | 7 | `0/10/1/1/0` | Vaal Cultivation Orb (930.3Ex), Jiquani's Thesis (146181.2Ex), Architect's Orb (3195.7Ex) |
| `vaultkeys` | Reliquary Keys | 9 | 91,748 | 8 | 1 | 4 | `0/8/1/0/0` | The Trialmaster's Reliquary Key (119068.7Ex), Zarokh's Reliquary Key: Against the Darkness (51607.0Ex), Zarokh's Reliquary Key: Temporalis (51305.7Ex) |
| `vaal` | Vaal | 8 | 49,743 | 8 | 8 | 8 | `0/3/3/2/0` | Vaal Catalysing Infuser (3165.5Ex), Vaal Armourer's Infuser (343.9Ex), Vaal Blacksmith's Infuser (145.4Ex) |

## 2. 全市场高流动性主力池（S_hub + A_high，中位小时成交额 >= 5,000 Ex）

| 资产名 | `asset_id` | 目录 | 分层 | 覆盖赛季数 | 累计 1H 行 | 中位价 (Ex) | 中位小时量 (Ex) | 直连枢纽 (Ex/Ch/Div) | 单件金币先验 |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | --- | ---: |
| Divine Orb | `divine` | `currency` | `S_hub` | 6 | 28,669 | 754.43 | 69,140,216 | `Y/Y/-` | 600 |
| Mirror of Kalandra | `mirror` | `currency` | `A_high` | 6 | 23,339 | 1853020.99 | 15,430,814 | `Y/-/Y` | 5000 |
| Chaos Orb | `chaos` | `currency` | `S_hub` | 6 | 28,672 | 47.80 | 9,605,255 | `Y/-/Y` | 200 |
| Omen of Whittling | `omen-of-whittling` | `ritual` | `A_high` | 6 | 28,592 | 8638.64 | 8,986,917 | `Y/Y/Y` | 300 |
| Omen of Light | `omen-of-light` | `ritual` | `A_high` | 5 | 21,891 | 5736.81 | 6,543,575 | `Y/Y/Y` | 300 |
| Hinekora's Lock | `hinekoras-lock` | `currency` | `A_high` | 5 | 14,868 | 541207.12 | 5,644,731 | `-/-/Y` | 3000 |
| Exalted Orb | `exalted` | `currency` | `S_hub` | 6 | 28,675 | 1.00 | 2,000,238 | `-/Y/Y` | 120 |
| Aldur's Saga | `aldurs-saga` | `expedition` | `A_high` | 2 | 4,599 | 395888.23 | 1,845,665 | `-/-/Y` | 180 |
| Ancient Jawbone | `ancient-jawbone` | `abyss` | `A_high` | 5 | 20,428 | 4663.64 | 1,707,661 | `Y/Y/Y` | 260 |
| Omen of Sinistral Annulment | `omen-of-sinistral-annulment` | `ritual` | `A_high` | 6 | 28,489 | 11255.14 | 1,556,242 | `Y/Y/Y` | 300 |
| Atziri's Communion | `atziris-communion` | `lineagesupportgems` | `A_high` | 3 | 7,051 | 274974.92 | 1,535,450 | `-/-/Y` | 350 |
| Aldur's Legacy | `aldurs-legacy` | `runes` | `A_high` | 3 | 6,824 | 362413.57 | 1,495,541 | `-/-/Y` | 140 |
| Omen of Sinistral Erasure | `omen-of-sinistral-erasure` | `ritual` | `A_high` | 6 | 28,493 | 11636.93 | 1,288,991 | `Y/Y/Y` | 300 |
| Omen of Dextral Annulment | `omen-of-dextral-annulment` | `ritual` | `A_high` | 6 | 28,495 | 8502.61 | 1,287,578 | `Y/Y/Y` | 300 |
| Garukhan's Resolve | `garukhans-resolve` | `lineagesupportgems` | `A_high` | 5 | 16,862 | 111264.10 | 1,242,368 | `-/-/Y` | 350 |
| Perfect Chaos Orb | `perfect-chaos-orb` | `currency` | `A_high` | 5 | 22,406 | 3458.55 | 1,232,683 | `Y/Y/Y` | 500 |
| Omen of Dextral Erasure | `omen-of-dextral-erasure` | `ritual` | `A_high` | 6 | 28,478 | 8699.60 | 1,101,824 | `Y/Y/Y` | 300 |
| Rakiata's Flow | `rakiatas-flow` | `lineagesupportgems` | `A_high` | 5 | 20,595 | 53244.57 | 1,098,747 | `-/-/Y` | 350 |
| Orb of Annulment | `annul` | `currency` | `A_high` | 6 | 28,657 | 255.69 | 1,005,514 | `Y/Y/Y` | 450 |
| Vaal Cultivation Orb | `vaal-cultivation-orb` | `incursion` | `A_high` | 4 | 14,345 | 930.34 | 798,351 | `Y/Y/Y` | 280 |
| Primary Calamity Fragment | `primary-calamity-fragment` | `fragments` | `A_high` | 3 | 10,567 | 2732.27 | 790,428 | `-/-/-` | 400 |
| Perfect Exalted Orb | `perfect-exalted-orb` | `currency` | `A_high` | 5 | 24,115 | 1107.29 | 786,221 | `Y/Y/Y` | 500 |
| Seraph's Heart | `seraphs-heart` | `lineagesupportgems` | `A_high` | 3 | 5,830 | 196035.17 | 762,833 | `-/-/Y` | 350 |
| Dialla's Desire | `diallas-desire` | `lineagesupportgems` | `A_high` | 5 | 18,988 | 26341.64 | 762,302 | `-/-/Y` | 350 |
| Omen of Homogenising Exaltation | `omen-of-homogenising-exaltation` | `ritual` | `A_high` | 2 | 8,282 | 5992.09 | 671,076 | `-/-/-` | 300 |
| Petition Splinter | `petition-splinter` | `ritual` | `A_high` | 3 | 12,407 | 1.76 | 653,930 | `-/-/-` | 300 |
| Ancient Collarbone | `ancient-collarbone` | `abyss` | `A_high` | 5 | 18,917 | 7006.33 | 632,964 | `Y/Y/Y` | 260 |
| Raven-Touched Shard | `raven-touched-shard` | `ritual` | `A_high` | 3 | 8,166 | 113849.77 | 611,506 | `-/-/Y` | 300 |
| Her Declaration | `her-declaration` | `lineagesupportgems` | `A_high` | 3 | 6,567 | 170230.79 | 584,725 | `-/-/Y` | 350 |
| Greater Chaos Orb | `greater-chaos-orb` | `currency` | `A_high` | 5 | 23,124 | 134.66 | 560,438 | `Y/Y/Y` | 300 |
| Carved Majesty | `carved-majesty` | `expedition` | `A_high` | 3 | 5,158 | 235973.53 | 550,874 | `-/-/Y` | 180 |
| Uul-Netol's Embrace | `uul-netols-embrace` | `lineagesupportgems` | `A_high` | 5 | 14,811 | 110879.92 | 547,678 | `-/-/Y` | 350 |
| Tertiary Calamity Fragment | `tertiary-calamity-fragment` | `fragments` | `A_high` | 3 | 10,451 | 1902.94 | 513,383 | `-/-/-` | 400 |
| Rigwald's Ferocity | `rigwalds-ferocity` | `lineagesupportgems` | `A_high` | 5 | 18,585 | 50459.72 | 505,573 | `-/-/Y` | 350 |
| Secondary Calamity Fragment | `secondary-calamity-fragment` | `fragments` | `A_high` | 3 | 10,458 | 2318.14 | 462,360 | `-/-/-` | 400 |
| Runic Splinter | `runic-splinter` | `fragments` | `A_high` | 3 | 12,028 | 29.94 | 459,143 | `-/-/-` | 400 |
| Ancient Rib | `ancient-rib` | `abyss` | `A_high` | 5 | 19,868 | 2129.94 | 441,098 | `Y/Y/Y` | 260 |
| Uhtred's Augury | `uhtreds-augury` | `lineagesupportgems` | `A_high` | 5 | 14,843 | 79618.59 | 404,695 | `-/Y/Y` | 350 |
| Jiquani's Thesis | `jiquanis-thesis` | `incursion` | `A_high` | 4 | 8,491 | 146181.17 | 303,531 | `-/-/Y` | 280 |
| Uncut Spirit Gem (Level 20) | `uncut-spirit-gem-20` | `uncutgems` | `A_high` | 5 | 21,145 | 5013.62 | 274,841 | `Y/Y/Y` | 200 |
| Perfect Flux | `perfect-flux` | `expedition` | `A_high` | 3 | 6,917 | 23582.51 | 271,526 | `Y/Y/Y` | 180 |
| Omen of Abyssal Echoes | `omen-of-abyssal-echoes` | `ritual` | `A_high` | 5 | 21,876 | 107.31 | 269,877 | `Y/Y/Y` | 300 |
| Fracturing Orb | `fracturing-orb` | `currency` | `A_high` | 6 | 28,619 | 3001.05 | 266,546 | `Y/Y/Y` | 600 |
| Refined Sibilant Catalyst | `refined-sibilant-catalyst` | `breach` | `A_high` | 3 | 9,342 | 7570.13 | 264,932 | `Y/Y/Y` | 160 |
| Esh's Radiance | `eshs-radiance` | `lineagesupportgems` | `A_high` | 5 | 15,440 | 21273.71 | 258,123 | `-/-/Y` | 350 |
| Uhtred's Exodus | `uhtreds-exodus` | `lineagesupportgems` | `A_high` | 5 | 15,358 | 25554.04 | 251,009 | `-/-/Y` | 350 |
| Simulacrum | `simulacrum` | `fragments` | `A_high` | 4 | 20,806 | 1196.13 | 250,093 | `Y/Y/Y` | 500 |
| Tul's Stillness | `tuls-stillness` | `lineagesupportgems` | `A_high` | 5 | 15,298 | 32240.76 | 236,589 | `-/-/Y` | 350 |
| Origin Core | `origin-core` | `fragments` | `A_high` | 3 | 8,674 | 6117.23 | 219,474 | `Y/Y/Y` | 400 |
| The Trialmaster's Reliquary Key | `the-trialmasters-reliquary-key` | `vaultkeys` | `A_high` | 6 | 6,460 | 119068.66 | 217,531 | `Y/-/Y` | 500 |
| Preserved Cranium | `preserved-cranium` | `abyss` | `A_high` | 5 | 20,112 | 3469.26 | 216,500 | `Y/Y/Y` | 260 |
| Uhtred's Omen | `uhtreds-omen` | `lineagesupportgems` | `A_high` | 5 | 15,426 | 9628.59 | 215,946 | `Y/Y/Y` | 350 |
| Refined Reaver Catalyst | `refined-reaver-catalyst` | `breach` | `A_high` | 3 | 9,293 | 3451.01 | 211,868 | `Y/Y/Y` | 160 |
| Architect's Orb | `architects-orb` | `incursion` | `A_high` | 4 | 15,419 | 3195.73 | 211,361 | `Y/Y/Y` | 280 |
| Faded Crisis Fragment | `faded-crisis-fragment` | `fragments` | `A_high` | 6 | 28,545 | 1129.92 | 207,792 | `Y/Y/Y` | 400 |
| Azmeri Reliquary Key | `azmeri-reliquary-key` | `fragments` | `A_high` | 5 | 4,809 | 152863.95 | 191,023 | `-/-/Y` | 400 |
| Omen of Chance | `omen-of-chance` | `ritual` | `A_high` | 5 | 15,151 | 5811.32 | 181,705 | `Y/Y/Y` | 300 |
| Head of the King | `head-of-the-king` | `ritual` | `A_high` | 3 | 10,504 | 1401.11 | 181,476 | `Y/Y/Y` | 300 |
| Tecrod's Gaze | `tecrods-gaze` | `abyss` | `A_high` | 4 | 14,155 | 11503.88 | 179,446 | `Y/Y/Y` | 260 |
| Breachlord Sac | `breachlord-sac` | `fragments` | `A_high` | 3 | 8,516 | 8867.26 | 172,323 | `Y/Y/Y` | 400 |

## 3. 各服双边互换对快照收集情况

| 赛季 / 来源 | 双边交易对数 | 备注 |
| --- | ---: | --- |
| `Forbidden Rites` (2026-09-08 赛季旺季缓存) | 1,457 | 612 节点完整星型网（Ex=577, Chaos=443, Div=320） |
| `Dawn of the Hunt` (最新实时双边 API) | 8 | 含双边 `ValueTraded`/`VolumeTraded`/`HighestStock` |
| `Rise of the Abyssal` (最新实时双边 API) | 16 | 含双边 `ValueTraded`/`VolumeTraded`/`HighestStock` |
| `Fate of the Vaal` (最新实时双边 API) | 44 | 含双边 `ValueTraded`/`VolumeTraded`/`HighestStock` |
| `Runes of Aldur` (最新实时双边 API) | 15 | 含双边 `ValueTraded`/`VolumeTraded`/`HighestStock` |
| `Forbidden Rites` (最新实时双边 API) | 49 | 含双边 `ValueTraded`/`VolumeTraded`/`HighestStock` |
| `Standard` (最新实时双边 API) | 777 | 含双边 `ValueTraded`/`VolumeTraded`/`HighestStock` |
