import type { ExchangeRateEdge, MarketSnapshot, MarketState, RecipeRule, SourceHealth } from "@/lib/types";
import { DEFAULT_LEAGUE, DEFAULT_REALM } from "@/lib/types";

const capturedAt = "2026-06-07T10:00:00.000Z";

const health: SourceHealth[] = [
  {
    sourceId: "poe2scout",
    status: "ok",
    lastCheckedAt: capturedAt,
    lastSuccessAt: capturedAt,
    freshnessMinutes: 18,
    rateLimitPolicy: "2 retries, exponential backoff, local file cache",
    sampleItemCount: 14,
    endpoint: "fixture:poe2scout",
  },
  {
    sourceId: "poe_ninja",
    status: "degraded",
    lastCheckedAt: capturedAt,
    lastFailureAt: capturedAt,
    freshnessMinutes: null,
    rateLimitPolicy: "2 retries, exponential backoff, local file cache",
    sampleItemCount: 6,
    errorMessage: "Fixture mirrors current endpoint failures and keeps scanner non-blocking.",
    endpoint: "fixture:poe_ninja",
  },
  {
    sourceId: "poe2db",
    status: "ok",
    lastCheckedAt: capturedAt,
    lastSuccessAt: capturedAt,
    freshnessMinutes: null,
    rateLimitPolicy: "Static recipe rules, refreshed manually when patch data changes",
    sampleItemCount: 8,
    endpoint: "fixture:poe2db",
  },
];

function snapshot(
  sourceId: string,
  assetId: string,
  assetName: string,
  category: string,
  priceEx: number,
  quantity: number,
  historyPrices: number[],
): MarketSnapshot {
  return {
    sourceId,
    league: DEFAULT_LEAGUE,
    realm: DEFAULT_REALM,
    capturedAt,
    assetId,
    assetName,
    category,
    subcategory: assetName,
    iconUrl: `https://web.poecdn.com/fixture/${assetId}.png`,
    metadata: {
      fixture: true,
      baseType: assetName,
      stackSize: 1,
      maxStackSize: category === "currency" ? 20 : 10,
    },
    priceEx,
    priceDiv: priceEx / 86,
    priceChaos: priceEx / 5.83,
    volume24h: quantity * priceEx,
    supply: quantity,
    demand: Math.round(quantity * 0.72),
    confidence: Math.min(1, 0.35 + Math.log10(quantity + 1) / 3),
    sourcePriceFields: {
      CurrentPrice: priceEx,
      CurrentQuantity: quantity,
      unit: "exalted",
    },
    history: historyPrices.map((price, index) => ({
      time: new Date(Date.parse(capturedAt) - (historyPrices.length - index) * 60 * 60 * 1000).toISOString(),
      priceEx: price,
      quantity: Math.max(1, Math.round(quantity * (0.6 + index * 0.06))),
    })),
  };
}

export const fixtureSnapshots: MarketSnapshot[] = [
  snapshot("poe2scout", "lesser-storm-rune", "Lesser Storm Rune", "runes", 0.42, 940, [0.38, 0.39, 0.4, 0.41, 0.42]),
  snapshot("poe2scout", "storm-rune", "Storm Rune", "runes", 1.6, 320, [1.42, 1.46, 1.51, 1.56, 1.6]),
  snapshot("poe2scout", "perfect-storm-rune", "Perfect Storm Rune", "runes", 5.4, 86, [4.7, 4.95, 5.05, 5.25, 5.4]),
  snapshot("poe2scout", "lesser-essence-of-haste", "Lesser Essence of Haste", "essences", 0.24, 2100, [0.23, 0.23, 0.24, 0.24, 0.24]),
  snapshot("poe2scout", "essence-of-haste", "Essence of Haste", "essences", 0.92, 780, [0.82, 0.85, 0.88, 0.9, 0.92]),
  snapshot("poe2scout", "greater-essence-of-haste", "Greater Essence of Haste", "essences", 2.72, 260, [2.51, 2.55, 2.61, 2.68, 2.72]),
  snapshot("poe2scout", "exalted", "Exalted Orb", "currency", 1, 250000, [1, 1, 1, 1, 1]),
  snapshot("poe2scout", "divine", "Divine Orb Fixture", "currency", 0.86, 16, [0.86, 0.86, 0.86, 0.86, 0.86]),
  snapshot("poe2scout", "chaos", "Chaos Orb", "currency", 5.83, 45000, [5.7, 5.74, 5.79, 5.82, 5.83]),
  snapshot("poe2scout", "vaal", "Vaal Orb", "currency", 1.32, 12500, [1.24, 1.25, 1.28, 1.31, 1.32]),
  snapshot("poe2scout", "gcp", "Gemcutter's Prism", "currency", 3.95, 8600, [3.82, 3.85, 3.89, 3.92, 3.95]),
  snapshot("poe_ninja", "vaal", "Vaal Orb", "currency", 1.49, 9800, [1.31, 1.34, 1.38, 1.44, 1.49]),
  snapshot("poe_ninja", "gcp", "Gemcutter's Prism", "currency", 3.58, 7000, [3.68, 3.64, 3.61, 3.6, 3.58]),
  snapshot("poe_ninja", "storm-rune", "Storm Rune", "runes", 1.82, 230, [1.45, 1.49, 1.58, 1.68, 1.82]),
  snapshot("poe_ninja", "lesser-storm-rune", "Lesser Storm Rune", "runes", 0.44, 760, [0.39, 0.41, 0.42, 0.43, 0.44]),
];

export const fixtureEdges: ExchangeRateEdge[] = [
  {
    sourceId: "poe2scout",
    league: DEFAULT_LEAGUE,
    realm: DEFAULT_REALM,
    capturedAt,
    fromAssetId: "exalted",
    fromAssetName: "Exalted Orb",
    toAssetId: "chaos",
    toAssetName: "Chaos Orb",
    rate: 0.23,
    fromPriceEx: 1,
    toPriceEx: 5.83,
    volumeEx: 9000,
    stock: 45000,
    confidence: 0.91,
  },
  {
    sourceId: "poe2scout",
    league: DEFAULT_LEAGUE,
    realm: DEFAULT_REALM,
    capturedAt,
    fromAssetId: "chaos",
    fromAssetName: "Chaos Orb",
    toAssetId: "vaal",
    toAssetName: "Vaal Orb",
    rate: 4.2,
    fromPriceEx: 5.83,
    toPriceEx: 1.32,
    volumeEx: 3100,
    stock: 12500,
    confidence: 0.82,
  },
  {
    sourceId: "poe2scout",
    league: DEFAULT_LEAGUE,
    realm: DEFAULT_REALM,
    capturedAt,
    fromAssetId: "vaal",
    fromAssetName: "Vaal Orb",
    toAssetId: "exalted",
    toAssetName: "Exalted Orb",
    rate: 1.32,
    fromPriceEx: 1.32,
    toPriceEx: 1,
    volumeEx: 2800,
    stock: 8700,
    confidence: 0.82,
  },
  {
    sourceId: "poe2scout",
    league: DEFAULT_LEAGUE,
    realm: DEFAULT_REALM,
    capturedAt,
    fromAssetId: "gcp",
    fromAssetName: "Gemcutter's Prism",
    toAssetId: "vaal",
    toAssetName: "Vaal Orb",
    rate: 2.72,
    fromPriceEx: 3.58,
    toPriceEx: 1.49,
    volumeEx: 1500,
    stock: 2600,
    confidence: 0.72,
  },
  {
    sourceId: "poe2scout",
    league: DEFAULT_LEAGUE,
    realm: DEFAULT_REALM,
    capturedAt,
    fromAssetId: "vaal",
    fromAssetName: "Vaal Orb",
    toAssetId: "gcp",
    toAssetName: "Gemcutter's Prism",
    rate: 0.42,
    fromPriceEx: 1.32,
    toPriceEx: 3.95,
    volumeEx: 1600,
    stock: 5200,
    confidence: 0.74,
  },
  {
    sourceId: "poe2scout",
    league: DEFAULT_LEAGUE,
    realm: DEFAULT_REALM,
    capturedAt,
    fromAssetId: "gcp",
    fromAssetName: "Gemcutter's Prism",
    toAssetId: "exalted",
    toAssetName: "Exalted Orb",
    rate: 3.2,
    fromPriceEx: 3.95,
    toPriceEx: 1,
    volumeEx: 1400,
    stock: 6800,
    confidence: 0.76,
  },
];

export const fixtureRecipes: RecipeRule[] = [
  {
    id: "fixture:lesser-storm-rune:storm-rune",
    inputAssetName: "Lesser Storm Rune",
    outputAssetName: "Storm Rune",
    inputQuantity: 3,
    outputQuantity: 1,
    sourceId: "poe2db",
    confidence: 0.82,
    notes: "Fixture rule based on 3:1 reforging family naming. Verify in game before use.",
  },
  {
    id: "fixture:lesser-essence-of-haste:essence-of-haste",
    inputAssetName: "Lesser Essence of Haste",
    outputAssetName: "Essence of Haste",
    inputQuantity: 3,
    outputQuantity: 1,
    sourceId: "poe2db",
    confidence: 0.82,
    notes: "Fixture rule based on 3:1 reforging family naming. Verify in game before use.",
  },
];

export const fixtureMarketState: MarketState = {
  refreshedAt: capturedAt,
  league: DEFAULT_LEAGUE,
  realm: DEFAULT_REALM,
  sourceHealth: health,
  snapshots: fixtureSnapshots,
  exchangeEdges: fixtureEdges,
  recipes: fixtureRecipes,
  rawSamples: [
    {
      sourceId: "poe2scout",
      capturedAt,
      endpoint: "fixture:poe2scout",
      statusCode: 200,
      excerpt: "Fixture contains market snapshots, category prices, and exchange edges.",
    },
    {
      sourceId: "poe2db",
      capturedAt,
      endpoint: "fixture:poe2db",
      statusCode: 200,
      excerpt: "Fixture contains conservative 3:1 recipe families.",
    },
  ],
  notes: ["Fixture data is for offline tests and UI fallback only."],
};

export function makeHistoricalFixtureStates(): MarketState[] {
  const offsets = [4, 3, 2, 1, 0];
  return offsets.map((hoursAgo, index) => {
    const time = new Date(Date.parse(capturedAt) - hoursAgo * 60 * 60 * 1000).toISOString();
    const multiplier = 0.9 + index * 0.035;
    return {
      ...fixtureMarketState,
      refreshedAt: time,
      sourceHealth: fixtureMarketState.sourceHealth.map((item) => ({
        ...item,
        lastCheckedAt: time,
        lastSuccessAt: item.lastSuccessAt ? time : undefined,
      })),
      snapshots: fixtureMarketState.snapshots.map((item) => ({
        ...item,
        capturedAt: time,
        priceEx: Number((item.priceEx * (item.assetId.includes("storm") ? multiplier : 0.96 + index * 0.02)).toFixed(4)),
      })),
      exchangeEdges: fixtureMarketState.exchangeEdges.map((edge) => ({
        ...edge,
        capturedAt: time,
        rate: Number((edge.rate * (0.98 + index * 0.008)).toFixed(6)),
      })),
    };
  });
}
