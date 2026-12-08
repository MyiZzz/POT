import type { SourceHealth, StrategyStep, StrategyType } from "@/lib/types";

export type Locale = "en" | "zh-Hant";

export type SearchParamsLike = Record<string, string | string[] | undefined>;

export function valueFromParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function resolveLocale(searchParams?: SearchParamsLike): Locale {
  const value = valueFromParam(searchParams?.lang);
  return value === "zh-Hant" ? "zh-Hant" : "en";
}

export function localeHref(path: string, locale: Locale): string {
  if (locale !== "zh-Hant" || path.includes("lang=zh-Hant")) {
    return path;
  }
  return `${path}${path.includes("?") ? "&" : "?"}lang=zh-Hant`;
}

export function oppositeLocale(locale: Locale): Locale {
  return locale === "zh-Hant" ? "en" : "zh-Hant";
}

export function relativeTimeLabel(value: string, locale: Locale, now = new Date()): string {
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) {
    return value;
  }
  const minutes = Math.max(0, Math.round((now.getTime() - time) / 60000));
  if (minutes < 60) {
    return locale === "zh-Hant" ? `${minutes} 分鐘前` : `${minutes}m ago`;
  }
  const hours = Math.round(minutes / 60);
  if (hours < 24) {
    return locale === "zh-Hant" ? `${hours} 小時前` : `${hours}h ago`;
  }
  const days = Math.round(hours / 24);
  return locale === "zh-Hant" ? `${days} 天前` : `${days}d ago`;
}

export const uiText = {
  en: {
    appEyebrow: "PoE2 international 0.5.5",
    appTitle: "Manual Arbitrage Console",
    dashboard: "Dashboard",
    navigation: "Navigation",
    marketScanner: "Market Scanner",
    guides: "Guides",
    updated: "Updated",
    manualOnlyShort: "Manual only",
    backtest: "Backtest",
    language: "Language",
    english: "English",
    traditionalChinese: "繁體中文",
    league: "league",
    lastRefresh: "last refresh",
    sourceHealthMetric: "source health",
    rankedDryRunStrategies: "ranked dry-run strategies",
    bestProfitLoss: "best P&L",
    nextValidation: "Next validation",
    sourceHealth: "Source health",
    adaptersFallback: "Adapters and fallback state",
    source: "Source",
    status: "Status",
    freshness: "Freshness",
    samples: "Samples",
    policy: "Policy",
    dryRunScanner: "Dry-run scanner",
    topManualCandidates: "Top manual strategy candidates",
    candidatesSubtitle: "manual candidates after fee and wear filters",
    minRoi: "Min ROI",
    minProfitLoss: "Min P&L",
    maxGoldFee: "Max gold fee",
    risk: "Risk",
    type: "Type",
    family: "Family",
    baseline: "Baseline",
    experimental: "Experimental",
    all: "All",
    low: "Low",
    medium: "Medium",
    high: "High",
    strategy: "Strategy",
    item: "Item",
    path: "Path",
    profitLoss: "P&L",
    suggestedSize: "Size",
    openDetail: "Open detail",
    netRoi: "Net ROI",
    net: "Net",
    wear: "Wear",
    liquidity: "Liquidity",
    spreadPersistence: "Persistence",
    prediction: "Prediction",
    noCandidates: "No candidate passes the selected filters.",
    applyFilters: "Apply",
    clearFilters: "Clear",
    costs: "Costs",
    feeWearBreakdown: "Fee and wear breakdown",
    netProfit: "Net profit",
    capital: "Capital",
    grossProfit: "Gross profit",
    expectedNextHour: "Expected T+1h",
    capacityFloor: "Capacity floor",
    roundingLoss: "Rounding loss",
    fillProbability: "Fill probability",
    executionEconomics: "Execution economics",
    manualPlaybook: "Manual playbook",
    abortConditions: "Abort conditions",
    routeSteps: "Route steps",
    action: "Action",
    asset: "Asset",
    qty: "Qty",
    price: "Price",
    notes: "Notes",
    predictionExplanation: "Prediction explanation",
    riskReasons: "Risk reasons",
    sourceRefs: "Source refs",
    goldCost: "Gold cost",
    gold: "gold",
    slippageWear: "Slippage wear",
    staleDataWear: "Stale data wear",
    sourceDisagreementWear: "Source disagreement wear",
    maxSourceDisagreement: "Max disagreement",
    volatilityWear: "Volatility wear",
    totalWear: "Total wear",
    simulation: "Simulation",
    backtestReview: "Backtest Review",
    equityCurve: "Equity curve",
    to: "to",
    fixtureReplay: "Strategy snapshot replay",
    totalNetRoi: "Total net ROI",
    winRate: "Win rate",
    maxDrawdown: "Max drawdown",
    capitalUtilization: "Capital utilization",
    goldConsumed: "Gold consumed",
    rejected: "Rejected",
    count: "Count",
    netRoiSum: "Net ROI sum",
    refreshMarketData: "Refresh market data",
    refresh: "Refresh",
    refreshing: "Refreshing",
    retry: "Retry",
    strategyDetail: "Strategy detail",
    strategyUnavailable: "Strategy unavailable",
    strategyUnavailableTitle: "This candidate is no longer in the current scan.",
    strategyUnavailableBody: "The link points to a candidate from a previous scan. Market prices, risk filters, or the top-list cutoff can remove it after refresh.",
    possibleReason: "Possible reason",
    matchedStaticRecipe: "Matched static recipe",
    backToScanner: "Back to scanner",
    backToDashboard: "Dashboard",
    ok: "ok",
    degraded: "degraded",
    down: "down",
    disabled: "disabled",
    lagResilientOnly: "1h-lag Maker only",
    lagResilience: "1h-lag resilience & Alva live guard",
    lagAdjustedRoi: "1h-lag safe ROI",
    makerAdjustedRoi: "Maker est. ROI",
    volatilityDrag: "1h vol buffer",
    persistenceScore: "Lag persistence",
    maxBuyLive: "Alva max buy",
    minSellLive: "Alva min sell",
    minLoopLive: "Alva min loop",
    maxDecayLive: "Max decay",
    makerReadyBadge: "Maker ready",
    hybridLimitBadge: "Limit verify",
    verifyOnlyBadge: "Verify live",
  },
  "zh-Hant": {
    appEyebrow: "PoE2 國際服 0.5.5",
    appTitle: "手動套利分析控制台",
    dashboard: "儀表板",
    navigation: "導覽",
    marketScanner: "市場掃描器",
    guides: "指南",
    updated: "已更新",
    manualOnlyShort: "僅手動",
    backtest: "回測",
    language: "語言",
    english: "English",
    traditionalChinese: "繁體中文",
    league: "聯賽",
    lastRefresh: "最近刷新",
    sourceHealthMetric: "資料源狀態",
    rankedDryRunStrategies: "已排名乾跑策略",
    bestProfitLoss: "最高 P&L",
    nextValidation: "下一次驗證目標",
    sourceHealth: "資料源狀態",
    adaptersFallback: "Adapter 與降級狀態",
    source: "資料源",
    status: "狀態",
    freshness: "新鮮度",
    samples: "樣本數",
    policy: "策略",
    dryRunScanner: "乾跑掃描器",
    topManualCandidates: "手動策略候選排行",
    candidatesSubtitle: "已扣除費用與磨損後的手動候選",
    minRoi: "最低 ROI",
    minProfitLoss: "最低 P&L",
    maxGoldFee: "最高金幣費",
    risk: "風險",
    type: "類型",
    family: "族群",
    baseline: "基準",
    experimental: "實驗",
    all: "全部",
    low: "低",
    medium: "中",
    high: "高",
    strategy: "策略",
    item: "物品",
    path: "路徑",
    profitLoss: "P&L",
    suggestedSize: "建議規模",
    openDetail: "開啟詳情",
    netRoi: "淨 ROI",
    net: "淨收益",
    wear: "磨損",
    liquidity: "流動性",
    spreadPersistence: "持續性",
    prediction: "預測",
    noCandidates: "沒有候選策略通過目前篩選條件。",
    applyFilters: "套用",
    clearFilters: "清除",
    costs: "成本",
    feeWearBreakdown: "手續費與磨損拆解",
    netProfit: "淨收益",
    capital: "資金",
    grossProfit: "毛收益",
    expectedNextHour: "預期 T+1h",
    capacityFloor: "容量下限",
    roundingLoss: "取整損耗",
    fillProbability: "成交機率",
    executionEconomics: "執行經濟性",
    manualPlaybook: "手動執行清單",
    abortConditions: "放棄條件",
    routeSteps: "路徑步驟",
    action: "動作",
    asset: "標的",
    qty: "數量",
    price: "價格",
    notes: "備註",
    predictionExplanation: "預測解釋",
    riskReasons: "風險原因",
    sourceRefs: "來源引用",
    goldCost: "金幣成本",
    gold: "金幣",
    slippageWear: "滑點磨損",
    staleDataWear: "資料陳舊磨損",
    sourceDisagreementWear: "來源差異磨損",
    maxSourceDisagreement: "最高來源差異",
    volatilityWear: "波動磨損",
    totalWear: "總磨損",
    simulation: "模擬",
    backtestReview: "回測檢視",
    equityCurve: "權益曲線",
    to: "至",
    fixtureReplay: "策略快照回放",
    totalNetRoi: "總淨 ROI",
    winRate: "勝率",
    maxDrawdown: "最大回撤",
    capitalUtilization: "資金使用率",
    goldConsumed: "金幣消耗",
    rejected: "已拒絕",
    count: "數量",
    netRoiSum: "淨 ROI 合計",
    refreshMarketData: "刷新市場資料",
    refresh: "刷新",
    refreshing: "刷新中",
    retry: "重試",
    strategyDetail: "策略詳情",
    strategyUnavailable: "策略已不在目前掃描結果",
    strategyUnavailableTitle: "這個候選已不在目前掃描結果中。",
    strategyUnavailableBody: "這個連結指向先前掃描產生的候選。刷新後，市場價格、風險篩選或排行截斷都可能讓它被移除。",
    possibleReason: "可能原因",
    matchedStaticRecipe: "命中的靜態配方",
    backToScanner: "返回掃描器",
    backToDashboard: "儀表板",
    ok: "正常",
    degraded: "降級",
    down: "離線",
    disabled: "停用",
    lagResilientOnly: "僅看抗 1h 延遲掛單",
    lagResilience: "抗 1h 延遲評估與 Alva 即時驗價底線",
    lagAdjustedRoi: "抗延遲保底 ROI",
    makerAdjustedRoi: "掛單預估 ROI",
    volatilityDrag: "1h 波動緩衝",
    persistenceScore: "抗延遲持續分",
    maxBuyLive: "Alva 最高買價",
    minSellLive: "Alva 最低賣價",
    minLoopLive: "Alva 最低環路倍數",
    maxDecayLive: "最大允許衰減",
    makerReadyBadge: "適合掛單",
    hybridLimitBadge: "限價核對",
    verifyOnlyBadge: "僅核對現價",
  },
} as const;

export function statusLabel(status: SourceHealth["status"], locale: Locale): string {
  return uiText[locale][status];
}

export function riskLabel(risk: "low" | "medium" | "high", locale: Locale): string {
  return uiText[locale][risk];
}

export function strategyTypeLabel(type: StrategyType, locale: Locale): string {
  if (locale === "en") {
    return type;
  }
  const labels: Record<StrategyType, string> = {
    cross_currency_flip: "跨來源/跨幣種價差",
    recipe_3_to_1: "3:1 重鑄套利",
    triangular: "三角換匯",
    quadrilateral: "四邊形換匯",
    multi_hop: "多跳換匯",
  };
  return labels[type];
}

export function actionLabel(action: StrategyStep["action"], locale: Locale): string {
  if (locale === "en") {
    return action;
  }
  const labels: Record<StrategyStep["action"], string> = {
    buy: "買入",
    sell: "賣出",
    convert: "換匯",
    craft: "製作",
    verify: "驗證",
  };
  return labels[action];
}

export function strategyTitle(title: string, locale: Locale): string {
  if (locale === "en") {
    return title;
  }
  const titleWithoutSpread = title.replace(" source spread", "");
  const translatedRoute = translateRouteTitle(titleWithoutSpread);
  const suffix = title.endsWith(" source spread") ? " 來源價差" : "";
  if (!translatedRoute) {
    return `${titleWithoutSpread}${suffix}`;
  }
  return `${titleWithoutSpread}（${translatedRoute}${suffix}）`;
}

const exactAssetTranslations: Record<string, string> = {
  "Mirror of Kalandra": "卡蘭德的魔鏡",
  "Hinekora's Lock": "悉妮蔻拉的髮絲",
  "Exalted Orb": "崇高石",
  "Perfect Exalted Orb": "完美崇高石",
  "Divine Orb": "神聖石",
  "Chaos Orb": "混沌石",
  "Greater Chaos Orb": "高階混沌石",
  "Perfect Chaos Orb": "完美混沌石",
  "Vaal Orb": "瓦爾寶珠",
  "Orb of Transmutation": "蛻變石",
  "Greater Orb of Transmutation": "高階蛻變石",
  "Perfect Orb of Transmutation": "完美蛻變石",
  "Orb of Augmentation": "增幅石",
  "Greater Orb of Augmentation": "高階增幅石",
  "Greater Exalted Orb": "高階崇高石",
  "Perfect Orb of Augmentation": "完美增幅石",
  "Perfect Jeweller's Orb": "完美工匠石",
  "Greater Jeweller's Orb": "高階工匠石",
  "Regal Orb": "富豪石",
  "Greater Regal Orb": "高階富豪石",
  "Perfect Regal Orb": "完美富豪石",
  "Orb of Annulment": "無效石",
  "Orb of Chance": "機會石",
  "Blacksmith's Whetstone": "磨刀石",
  "Armourer's Scrap": "護甲片",
  "Gemcutter's Prism": "寶石匠的稜鏡",
  "Glassblower's Bauble": "玻璃彈珠",
  "Fracturing Orb": "破裂石",
  "Ancient Rib": "遠古肋骨",
  "Origin Spark": "原初光輝",
  "Origin Cradle": "起源搖籃",
  "Omen of Light": "光明之兆",
  "Weathered Crisis Fragment": "風化危機碎片",
  "Reaver Catalyst": "掠奪催化劑",
  "Refined Neural Catalyst": "精煉神經催化劑",
  "Refined Uul-Netol's Catalyst": "精煉烏爾尼多催化劑",
  "Ancient Crisis Fragment": "遠古危機碎片",
};

const essenceTranslations: Record<string, string> = {
  Abrasion: "磨蝕",
  Alacrity: "迅捷",
  Battle: "戰鬥",
  Command: "號令",
  Electricity: "閃電",
  Enhancement: "強化",
  Flames: "烈焰",
  Grounding: "接地",
  Haste: "急速",
  Ice: "寒冰",
  Insulation: "絕緣",
  Mind: "心智",
  Opulence: "豐裕",
  Ruin: "毀滅",
  Seeking: "追尋",
  Sorcery: "巫術",
  Thawing: "解凍",
  Infinite: "無限",
  Abyss: "深淵",
  Breach: "裂痕",
  Delirium: "譫妄",
  Hysteria: "歇斯底里",
  Horror: "恐懼",
  Insanity: "瘋狂",
};

const runeTranslations: Record<string, string> = {
  Adept: "熟練",
  Body: "身軀",
  Charging: "充能",
  Desert: "沙漠",
  Glacial: "冰川",
  Inspiration: "啟發",
  Iron: "鐵",
  Mind: "心智",
  Rebirth: "重生",
  Resolve: "決意",
  Robust: "強健",
  Stone: "石",
  Storm: "風暴",
  Vision: "視野",
  Ward: "護衛",
  Leadership: "領導",
  Tithing: "奉獻",
  Alacrity: "迅捷",
  Nobility: "高貴",
};

const adjectiveTranslations: Record<string, string> = {
  Lesser: "低階",
  Greater: "高階",
  Perfect: "完美",
};

function splitTier(name: string): { tier: string | null; rest: string } {
  for (const tier of Object.keys(adjectiveTranslations)) {
    if (name.startsWith(`${tier} `)) {
      return { tier, rest: name.slice(tier.length + 1) };
    }
  }
  return { tier: null, rest: name };
}

function tierPrefix(tier: string | null): string {
  return tier ? adjectiveTranslations[tier] : "";
}

function translateEssence(name: string): string | null {
  const { tier, rest } = splitTier(name);
  const match = rest.match(/^Essence of (?:the )?(.+)$/);
  if (!match) {
    return null;
  }
  const base = essenceTranslations[match[1]];
  return base ? `${tierPrefix(tier)}${base}精髓` : `${tierPrefix(tier)}${match[1]}精髓`;
}

function translateRune(name: string): string | null {
  const { tier, rest } = splitTier(name);
  const simple = rest.match(/^(.+) Rune$/);
  if (simple) {
    const base = runeTranslations[simple[1]];
    return base ? `${tierPrefix(tier)}${base}符文` : `${tierPrefix(tier)}${simple[1]}符文`;
  }
  const named = rest.match(/^(.+)'s Rune of (.+)$/);
  if (named) {
    const base = runeTranslations[named[2]] ?? named[2];
    return `${named[1]}的${base}符文`;
  }
  return null;
}

export function assetNameLabel(name: string, locale: Locale): string {
  if (locale === "en") {
    return name;
  }
  if (name.includes(" -> ")) {
    const translatedRoute = translateRouteTitle(name);
    return translatedRoute ? `${name}（${translatedRoute}）` : name;
  }
  const translated = translateAssetName(name);
  return translated ? `${name}（${translated}）` : name;
}

export function translateAssetName(name: string): string | null {
  if (exactAssetTranslations[name]) {
    return exactAssetTranslations[name];
  }
  return translateEssence(name) ?? translateRune(name);
}

function translateRouteTitle(title: string): string | null {
  const separator = title.includes(" -> ") ? " -> " : title.includes(" x3 -> ") ? " x3 -> " : null;
  if (title.includes(" x3 -> ")) {
    const [input, output] = title.split(" x3 -> ");
    const inputZh = translateAssetName(input);
    const outputZh = translateAssetName(output);
    return inputZh || outputZh ? `${inputZh ?? input} x3 -> ${outputZh ?? output}` : null;
  }
  if (separator) {
    const parts = title.split(separator);
    const translated = parts.map((part) => translateAssetName(part) ?? part);
    return translated.some((part, index) => part !== parts[index]) ? translated.join(separator) : null;
  }
  return translateAssetName(title);
}

const zhPhraseMap: Record<string, string> = {
  "Dry-run only: no game input, clicking, order placement, or trading is performed.":
    "僅乾跑：不會執行任何遊戲輸入、點擊、掛單或交易。",
  "No strategy passed filters. Check source health, liquidity, freshness, and min ROI.":
    "沒有策略通過篩選。請檢查資料源狀態、流動性、新鮮度與最低 ROI。",
  "Verify input buy price in the in-game Currency Exchange or trade UI.":
    "在遊戲內貨幣交易所或交易介面手動確認輸入品買入價格。",
  "Buy inputs manually after checking the current exchange.":
    "確認目前交易所價格後，手動買入輸入品。",
  "Use Reforging Bench manually. No game input is automated.":
    "手動使用重鑄台。不會自動執行任何遊戲輸入。",
  "Sell only after confirming current output bids.":
    "只有在確認目前輸出品買盤後才手動賣出。",
  "Manual buy if current quote still matches poe2scout.":
    "若目前報價仍與 poe2scout 接近，才手動買入。",
  "Manual sell only after confirming poe2scout estimate is still fillable.":
    "確認 poe2scout 估值仍可成交後，才手動賣出。",
  "Verify output sell price and available demand.":
    "手動確認輸出品賣出價格與可見需求。",
  "Craft one batch first before scaling.":
    "放大規模前先手動製作一組測試。",
  "Abort if net ROI after visible fees falls below the configured threshold.":
    "若扣除可見費用後的淨 ROI 低於設定門檻，立即放棄。",
  "Verify both quoted prices manually before acting.":
    "操作前手動確認兩邊報價。",
  "Use the smaller side of observed liquidity as the cap.":
    "以觀察到的較小流動性一側作為上限。",
  "Do not scale if either side has moved or has no visible counterparties.":
    "若任一側價格已移動或沒有可見對手方，不要放大規模。",
  "Verify every leg in order before committing capital.":
    "投入資金前依序確認每一段路徑。",
  "Run one smallest-size conversion loop first.":
    "先用最小規模手動跑一輪換匯。",
  "Abort if any leg has insufficient stock or visible rate moved lower.":
    "若任一段庫存不足或可見匯率變差，立即放棄。",
  "Main risks are ordinary spread decay and manual fill uncertainty.":
    "主要風險是常見價差衰減與手動成交不確定性。",
  "This scanner is driven by source/endpoint spread and is sensitive to stale quotes.":
    "此掃描器依賴來源/端點價差，對過期報價很敏感。",
  "Multi-leg routes can disappear between manual checks.":
    "多段路徑可能在手動確認期間消失。",
  "Triangle baseline routes can decay between source snapshots and manual checks.":
    "三角基準路徑可能在來源快照與手動確認期間衰減。",
  "Quadrilateral routes compound four manual fills and should be tested at minimum size first.":
    "四邊形路徑疊加四次手動成交風險，應先用最小規模測試。",
  "Experimental multi-hop routes require separate benchmark review before scaling.":
    "實驗性多跳路徑在放大規模前需要單獨基準審查。",
  "Source or endpoint price disagreement is elevated.":
    "來源或端點價格差異偏高。",
  "Market data is older than 90 minutes.":
    "市場資料已超過 90 分鐘。",
  "Recent price volatility increases fill risk.":
    "近期價格波動提高成交風險。",
  "Observed liquidity is thin for this route.":
    "此路徑觀察到的流動性偏薄。",
  "Input or output price is missing or stale.":
    "輸入品或輸出品價格缺失或過期。",
  "Observed input or output volume cannot support the recommended size.":
    "觀察到的輸入品或輸出品成交量不足以支撐建議規模。",
  "The Reforging Bench recipe does not match the static rule when checked manually.":
    "手動確認時，重鑄台配方與靜態規則不一致。",
  "User-Agent, 2 retries, exponential backoff, one refresh per requested run":
    "User-Agent、2 次重試、指數退避；每次請求只刷新一次。",
  "User-Agent, 2 retries, exponential backoff, local file cache; endpoint disabled on 400/404":
    "User-Agent、2 次重試、指數退避、本地檔案快取；400/404 時停用端點。",
  "Static reference fetch only; recipe generation uses local conservative naming rules":
    "僅抓取靜態參考；配方生成使用本地保守命名規則。",
  "Only one source or endpoint estimate is available.":
    "只有一個來源或端點估值可用。",
  "The spread is consumed by slippage, gold cost, stale data, or source disagreement wear.":
    "價差被滑點、金幣成本、資料陳舊或來源差異磨損吃掉。",
  "Any route leg is missing current visible liquidity.":
    "任一路徑段缺少目前可見流動性。",
  "Net ROI is below fees and wear.":
    "淨 ROI 低於手續費與磨損。",
  "The route requires automated clicking or order placement.":
    "該路徑需要自動點擊或掛單，已超出手動邊界。",
};

export function localizePhrase(text: string, locale: Locale): string {
  if (locale === "en") {
    return text;
  }
  if (zhPhraseMap[text]) {
    return zhPhraseMap[text];
  }
  if (text.startsWith("Liquidity contributes ")) {
    return text
      .replace("Liquidity contributes ", "流動性貢獻 ")
      .replace("/100.", "/100。");
  }
  if (text.startsWith("Source agreement contributes ")) {
    return text
      .replace("Source agreement contributes ", "來源一致性貢獻 ")
      .replace("/100.", "/100。");
  }
  if (text.startsWith("Momentum is ")) {
    return text
      .replace("Momentum is ", "動量為 ")
      .replace(" with volatility ", "，波動率為 ")
      .replace(".", "。");
  }
  if (text.startsWith("Freshness score is ")) {
    return text
      .replace("Freshness score is ", "新鮮度評分為 ")
      .replace("/100.", "/100。");
  }
  if (text.includes("strategy candidates passed conservative fee and wear filters.")) {
    return text
      .replace("strategy candidates passed conservative fee and wear filters.", "個策略候選通過保守手續費與磨損篩選。");
  }
  if (text.startsWith("Manual conversion only. Estimated route rate ")) {
    return text
      .replace("Manual conversion only. Estimated route rate ", "僅手動換匯。估計路徑匯率 ")
      .replace(" from ", "，來源 ");
  }
  if (text.startsWith("Step ")) {
    return text
      .replace("Step ", "步驟 ")
      .replace("verify the opening ", "確認開局 ")
      .replace(" size and every visible quote before committing capital.", " 規模與所有可見報價後再投入資金。")
      .replace("manually convert about ", "手動換出約 ")
      .replace("manually convert ", "手動將 ")
      .replace(" into ", " 兌換為 ")
      .replace("; expected output ", "；預期輸出 ")
      .replace("; abort if the visible rate is lower than the source rate.", "；若可見匯率低於來源匯率則放棄。")
      .replace(" at route rate ", "，路徑匯率 ")
      .replace(" from ", "，來源 ")
      .replace("close back into ", "收尾換回 ")
      .replace(" and verify the final output exceeds the starting amount after wear.", "，並確認扣除磨損後最終輸出高於起始數量。");
  }
  return text;
}
