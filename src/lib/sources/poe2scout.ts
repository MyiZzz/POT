import type { SourceAdapter, SourceContext, SourceRefreshResult } from "@/lib/sources/SourceAdapter";
import { excerptJson, fetchJson, rawSampleFromFetch } from "@/lib/sources/http";
import type { ExchangeRateEdge, MarketSnapshot, PricePoint, RawSample, SourceHealth } from "@/lib/types";

type ScoutLeague = {
  Value: string;
  IsCurrent: boolean;
  DivinePrice?: number;
  ChaosDivinePrice?: number;
  BaseCurrencyApiId?: string;
  BaseCurrencyText?: string;
};

type ScoutCategoryResponse = {
  CurrentPage: number;
  Pages: number;
  Total: number;
  Items: ScoutCurrencyItem[];
};

type ScoutUniqueCategoryResponse = {
  CurrentPage: number;
  Pages: number;
  Total: number;
  Items: ScoutUniqueItem[];
};

type ScoutCategoryRef = {
  ApiId: string;
  Label: string;
  Icon: string;
};

type ScoutCategoryListResponse = {
  CurrencyCategories?: ScoutCategoryRef[];
  UniqueCategories?: ScoutCategoryRef[];
};

type ScoutPriceLog = {
  Price?: unknown;
  Time?: unknown;
  Quantity?: unknown;
};

type ScoutCurrencyItem = {
  CurrencyItemId: number;
  ItemId: number;
  CurrencyCategoryId?: number;
  ApiId: string;
  Text: string;
  CategoryApiId: string;
  IconUrl?: string;
  ItemMetadata?: ScoutItemMetadata;
  CurrentPrice?: number;
  CurrentQuantity?: unknown;
  PriceLogs?: unknown;
};

type ScoutUniqueItem = {
  UniqueItemId: number;
  ItemId: number;
  IconUrl?: string | null;
  Text: string;
  Name: string;
  CategoryApiId: string;
  ItemMetadata?: ScoutItemMetadata | null;
  Type: string;
  IsChanceable?: boolean | null;
  CurrentPrice?: number | null;
  CurrentQuantity?: unknown;
  PriceLogs?: unknown;
};

type ScoutItemMetadata = {
  name?: unknown;
  base_type?: unknown;
  icon?: unknown;
  stack_size?: unknown;
  max_stack_size?: unknown;
  description?: unknown;
  effect?: unknown;
};

type ScoutSnapshotPair = {
  Volume?: unknown;
  BaseCurrencyApiId?: string;
  BaseCurrencyText?: string;
  CurrencyOne?: ScoutCurrencyItem;
  CurrencyTwo?: ScoutCurrencyItem;
  CurrencyOneData?: ScoutPairSide;
  CurrencyTwoData?: ScoutPairSide;
};

type ScoutPairSide = {
  RelativePrice?: string;
  VolumeTraded?: unknown;
  HighestStock?: unknown;
};

type ScoutPairRates = {
  onePriceEx?: number;
  skippedFields: number;
  twoPriceEx?: number;
};

type ArrayShapeResult<T> = {
  items: T[];
  malformed: boolean;
};

type RecordArrayShapeResult<T> = ArrayShapeResult<T> & {
  ignoredRows: number;
};

const BASE_URL = "https://api.poe2scout.com/api";
export const FALLBACK_POE2SCOUT_CURRENCY_CATEGORIES = [
  "abyss",
  "breach",
  "currency",
  "delirium",
  "essences",
  "expedition",
  "fragments",
  "idol",
  "incursion",
  "lineagesupportgems",
  "ritual",
  "runes",
  "ultimatum",
  "uncutgems",
  "vaal",
  "vaultkeys",
  "verisium",
] as const;

export const FALLBACK_POE2SCOUT_UNIQUE_CATEGORIES = [
  "accessory",
  "armour",
  "flask",
  "jewel",
  "map",
  "sanctum",
  "weapon",
] as const;

function apiUrl(context: SourceContext, path: string): string {
  return `${BASE_URL}/${encodeURIComponent(context.realm)}/Leagues/${encodeURIComponent(context.league)}${path}`;
}

function makeHealth(
  context: SourceContext,
  status: SourceHealth["status"],
  sampleItemCount: number,
  endpoint: string,
  errorMessage?: string,
): SourceHealth {
  return {
    sourceId: "poe2scout",
    status,
    lastCheckedAt: context.capturedAt,
    lastSuccessAt: status === "ok" ? context.capturedAt : undefined,
    lastFailureAt: status === "ok" ? undefined : context.capturedAt,
    freshnessMinutes: status === "ok" ? 0 : null,
    rateLimitPolicy: "User-Agent, 2 retries, exponential backoff, one refresh per requested run",
    sampleItemCount,
    endpoint,
    errorMessage,
  };
}

function cleanString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function cleanRecord(values: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined && value !== null));
}

function cleanOptionalString(value: unknown): { skipped: number; value?: string } {
  if (value === undefined || value === null) {
    return { skipped: 0 };
  }
  const normalized = cleanString(value);
  if (typeof value === "string") {
    return normalized ? { skipped: 0, value: normalized } : { skipped: 0 };
  }
  return { skipped: 1 };
}

function cleanOptionalNumber(value: unknown): { skipped: number; value?: number } {
  if (value === undefined || value === null) {
    return { skipped: 0 };
  }
  if (typeof value === "string" && !value.trim()) {
    return { skipped: 0 };
  }
  const normalized = Number(value);
  return Number.isFinite(normalized) && normalized >= 0 ? { skipped: 0, value: normalized } : { skipped: 1 };
}

function expectedArray<T>(value: unknown): ArrayShapeResult<T> {
  if (Array.isArray(value)) {
    return { items: value as T[], malformed: false };
  }
  return { items: [], malformed: value !== undefined && value !== null };
}

function expectedRecordArray<T extends object>(value: unknown): RecordArrayShapeResult<T> {
  const rows = expectedArray<unknown>(value);
  const items = rows.items.filter((item): item is T => Boolean(item) && typeof item === "object");
  return {
    items,
    malformed: rows.malformed,
    ignoredRows: rows.items.length - items.length,
  };
}

function normalizedNonNegativeNumber(value: unknown): { skipped: number; value?: number } {
  return cleanOptionalNumber(value);
}

function requiredPositiveNumber(value: unknown): { skipped: number; value?: number } {
  if (value === undefined || value === null) {
    return { skipped: 1 };
  }
  if (typeof value === "string" && !value.trim()) {
    return { skipped: 1 };
  }
  const normalized = Number(value);
  return Number.isFinite(normalized) && normalized > 0 ? { skipped: 0, value: normalized } : { skipped: 1 };
}

function normalizedPairRates(pair: ScoutSnapshotPair): ScoutPairRates {
  const onePrice = requiredPositiveNumber(pair.CurrencyOneData?.RelativePrice);
  const twoPrice = requiredPositiveNumber(pair.CurrencyTwoData?.RelativePrice);
  return {
    onePriceEx: onePrice.value,
    skippedFields: onePrice.skipped + twoPrice.skipped,
    twoPriceEx: twoPrice.value,
  };
}

function normalizedPairLiquidity(pair: ScoutSnapshotPair): { skippedFields: number; stock?: number; volume?: number } {
  const pairVolume = normalizedNonNegativeNumber(pair.Volume);
  const oneVolume = normalizedNonNegativeNumber(pair.CurrencyOneData?.VolumeTraded);
  const twoVolume = normalizedNonNegativeNumber(pair.CurrencyTwoData?.VolumeTraded);
  const oneStock = normalizedNonNegativeNumber(pair.CurrencyOneData?.HighestStock);
  const twoStock = normalizedNonNegativeNumber(pair.CurrencyTwoData?.HighestStock);
  const sideVolumeValues = [oneVolume.value, twoVolume.value].filter((volume): volume is number => volume !== undefined);
  const stockValues = [oneStock.value, twoStock.value].filter((stock): stock is number => stock !== undefined);
  return {
    skippedFields: pairVolume.skipped + oneVolume.skipped + twoVolume.skipped + oneStock.skipped + twoStock.skipped,
    stock: stockValues.length ? Math.max(...stockValues) : undefined,
    volume: pairVolume.value ?? (sideVolumeValues.length ? Math.max(...sideVolumeValues) : undefined),
  };
}

function exchangeEdgeKey(edge: ExchangeRateEdge): string {
  return `${edge.sourceId}:${edge.league}:${edge.realm}:${edge.capturedAt}:${edge.fromAssetId}->${edge.toAssetId}`;
}

function exchangeEdgeCapacity(edge: ExchangeRateEdge): number {
  return edge.volumeEx ?? edge.stock ?? 0;
}

function isPreferredExchangeEdge(candidate: ExchangeRateEdge, current: ExchangeRateEdge): boolean {
  if (candidate.confidence !== current.confidence) {
    return candidate.confidence > current.confidence;
  }
  return exchangeEdgeCapacity(candidate) > exchangeEdgeCapacity(current);
}

function dedupeExchangeEdges(edges: ExchangeRateEdge[]): { collapsed: number; edges: ExchangeRateEdge[] } {
  const deduped = new Map<string, ExchangeRateEdge>();
  for (const edge of edges) {
    const key = exchangeEdgeKey(edge);
    const current = deduped.get(key);
    if (!current || isPreferredExchangeEdge(edge, current)) {
      deduped.set(key, edge);
    }
  }
  return {
    collapsed: edges.length - deduped.size,
    edges: [...deduped.values()].sort((a, b) => exchangeEdgeCapacity(b) - exchangeEdgeCapacity(a)),
  };
}

function cleanOptionalStringArray(value: unknown): { skipped: number; value?: string[] } {
  if (value === undefined || value === null) {
    return { skipped: 0 };
  }
  if (!Array.isArray(value)) {
    return { skipped: 1 };
  }
  let skipped = 0;
  const values: string[] = [];
  for (const entry of value) {
    const normalized = cleanString(entry);
    if (normalized) {
      values.push(normalized);
    } else {
      skipped += 1;
    }
  }
  return { skipped, value: values.length ? values : undefined };
}

function normalizeItemMetadata(
  item: {
    CurrencyItemId?: number;
    UniqueItemId?: number;
    ItemId: number;
    CurrencyCategoryId?: number;
    ApiId?: string | null;
    Text: string;
    CategoryApiId: string;
    IconUrl?: string | null;
    ItemMetadata?: ScoutItemMetadata | null;
    Name?: string | null;
    Type?: string | null;
    IsChanceable?: boolean | null;
  },
  kind: "currency" | "unique",
): { baseType?: string; iconUrl?: string; metadata: Record<string, unknown>; skippedFields: number } {
  let skippedFields = 0;
  const rawMetadata = item.ItemMetadata && typeof item.ItemMetadata === "object" && !Array.isArray(item.ItemMetadata)
    ? item.ItemMetadata
    : undefined;
  if (item.ItemMetadata !== undefined && item.ItemMetadata !== null && !rawMetadata) {
    skippedFields += 1;
  }
  const sourceIcon = cleanOptionalString(item.IconUrl);
  const metadataIcon = cleanOptionalString(rawMetadata?.icon);
  const metadataName = cleanOptionalString(rawMetadata?.name);
  const baseType = cleanOptionalString(rawMetadata?.base_type);
  const stackSize = cleanOptionalNumber(rawMetadata?.stack_size);
  const maxStackSize = cleanOptionalNumber(rawMetadata?.max_stack_size);
  const description = cleanOptionalString(rawMetadata?.description);
  const effects = cleanOptionalStringArray(rawMetadata?.effect);
  skippedFields += sourceIcon.skipped
    + metadataIcon.skipped
    + metadataName.skipped
    + baseType.skipped
    + stackSize.skipped
    + maxStackSize.skipped
    + description.skipped
    + effects.skipped;

  return {
    baseType: baseType.value,
    iconUrl: sourceIcon.value ?? metadataIcon.value,
    metadata: cleanRecord({
      kind,
      currencyItemId: item.CurrencyItemId,
      uniqueItemId: item.UniqueItemId,
      itemId: item.ItemId,
      currencyCategoryId: item.CurrencyCategoryId,
      apiId: item.ApiId,
      categoryApiId: item.CategoryApiId,
      displayText: item.Text,
      itemName: item.Name,
      itemType: item.Type,
      isChanceable: item.IsChanceable,
      metadataName: metadataName.value,
      baseType: baseType.value,
      stackSize: stackSize.value,
      maxStackSize: maxStackSize.value,
      description: description.value,
      effects: effects.value,
      sourceIconUrl: sourceIcon.value,
      metadataIconUrl: metadataIcon.value,
    }),
    skippedFields,
  };
}

function categoryApiIds(categories?: unknown): { ignored: number; duplicates: number; malformed: boolean; values: string[] } {
  const categoryRows = expectedRecordArray<ScoutCategoryRef>(categories);
  const ids = categoryRows.items.map((category) => cleanString(category.ApiId));
  const values = ids.filter((category): category is string => Boolean(category));
  const uniqueValues = [...new Set(values)].sort();
  return {
    ignored: categoryRows.ignoredRows + ids.length - values.length,
    duplicates: values.length - uniqueValues.length,
    malformed: categoryRows.malformed,
    values: uniqueValues,
  };
}

function normalizePriceHistory(logs?: unknown): { history?: PricePoint[]; skipped: number } {
  const rows = expectedRecordArray<ScoutPriceLog>(logs);
  if (!rows.items.length) {
    return { skipped: rows.malformed ? 1 : rows.ignoredRows };
  }
  const history: PricePoint[] = [];
  let skipped = rows.ignoredRows + (rows.malformed ? 1 : 0);
  for (const log of rows.items) {
    const time = cleanString(log.Time);
    const priceEx = Number(log.Price);
    if (!time || Number.isNaN(Date.parse(time)) || !Number.isFinite(priceEx) || priceEx <= 0) {
      skipped += 1;
      continue;
    }
    const quantity = Number(log.Quantity);
    history.push({
      time,
      priceEx,
      quantity: Number.isFinite(quantity) && quantity >= 0 ? quantity : undefined,
    });
  }
  return {
    history: history.length ? history : undefined,
    skipped,
  };
}

export function poe2ScoutCurrencyCategoriesFromResponse(response?: ScoutCategoryListResponse | null): string[] {
  const categories = categoryApiIds(response?.CurrencyCategories).values;
  return categories.length ? categories : [...FALLBACK_POE2SCOUT_CURRENCY_CATEGORIES];
}

export function poe2ScoutUniqueCategoriesFromResponse(response?: ScoutCategoryListResponse | null): string[] {
  const categories = categoryApiIds(response?.UniqueCategories).values;
  return categories.length ? categories : [...FALLBACK_POE2SCOUT_UNIQUE_CATEGORIES];
}

function toSnapshot(
  item: ScoutCurrencyItem,
  context: SourceContext,
  capturedAt: string,
  divinePrice?: number,
  chaosDivinePrice?: number,
): { snapshot: MarketSnapshot; skippedHistoryPoints: number; skippedMetadataFields: number; skippedQuantityFields: number } | null {
  const priceEx = Number(item.CurrentPrice);
  if (!Number.isFinite(priceEx) || priceEx <= 0) {
    return null;
  }
  const quantity = normalizedNonNegativeNumber(item.CurrentQuantity);
  const currentQuantity = quantity.value ?? 0;
  const metadata = normalizeItemMetadata(item, "currency");
  const history = normalizePriceHistory(item.PriceLogs);
  return {
    snapshot: {
      sourceId: "poe2scout",
      league: context.league,
      realm: context.realm,
      capturedAt,
      assetId: item.ApiId,
      assetName: item.Text,
      category: item.CategoryApiId,
      subcategory: metadata.baseType,
      iconUrl: metadata.iconUrl,
      metadata: metadata.metadata,
      priceEx,
      priceDiv: divinePrice && divinePrice > 0 ? priceEx / divinePrice : undefined,
      priceChaos: divinePrice && chaosDivinePrice && chaosDivinePrice > 0 ? (priceEx / divinePrice) * chaosDivinePrice : undefined,
      volume24h: currentQuantity > 0 ? currentQuantity * priceEx : undefined,
      supply: currentQuantity || undefined,
      demand: currentQuantity ? Math.round(currentQuantity * 0.7) : undefined,
      confidence: Math.max(0.15, Math.min(1, 0.28 + Math.log10(currentQuantity + 1) / 3)),
      sourcePriceFields: {
        CurrentPrice: priceEx,
        CurrentQuantity: currentQuantity,
        CurrencyItemId: item.CurrencyItemId,
        ItemId: item.ItemId,
        CurrencyCategoryId: item.CurrencyCategoryId ?? null,
      },
      rawExcerpt: excerptJson({
        ApiId: item.ApiId,
        Text: item.Text,
        CategoryApiId: item.CategoryApiId,
        CurrencyCategoryId: item.CurrencyCategoryId,
        IconUrl: metadata.iconUrl,
        CurrentPrice: item.CurrentPrice,
        CurrentQuantity: item.CurrentQuantity,
      }),
      history: history.history,
    },
    skippedHistoryPoints: history.skipped,
    skippedMetadataFields: metadata.skippedFields,
    skippedQuantityFields: quantity.skipped,
  };
}

function toUniqueSnapshot(
  item: ScoutUniqueItem,
  context: SourceContext,
  capturedAt: string,
  divinePrice?: number,
  chaosDivinePrice?: number,
): { snapshot: MarketSnapshot; skippedHistoryPoints: number; skippedMetadataFields: number; skippedQuantityFields: number } | null {
  const priceEx = Number(item.CurrentPrice);
  if (!Number.isFinite(priceEx) || priceEx <= 0) {
    return null;
  }
  const quantity = normalizedNonNegativeNumber(item.CurrentQuantity);
  const currentQuantity = quantity.value ?? 0;
  const metadata = normalizeItemMetadata(item, "unique");
  const history = normalizePriceHistory(item.PriceLogs);
  return {
    snapshot: {
      sourceId: "poe2scout",
      league: context.league,
      realm: context.realm,
      capturedAt,
      assetId: `unique-${item.ItemId}`,
      assetName: item.Text,
      category: item.CategoryApiId,
      subcategory: cleanString(item.Type) ?? metadata.baseType,
      iconUrl: metadata.iconUrl,
      metadata: metadata.metadata,
      priceEx,
      priceDiv: divinePrice && divinePrice > 0 ? priceEx / divinePrice : undefined,
      priceChaos: divinePrice && chaosDivinePrice && chaosDivinePrice > 0 ? (priceEx / divinePrice) * chaosDivinePrice : undefined,
      volume24h: currentQuantity > 0 ? currentQuantity * priceEx : undefined,
      supply: currentQuantity || undefined,
      demand: currentQuantity ? Math.round(currentQuantity * 0.55) : undefined,
      confidence: Math.max(0.12, Math.min(0.92, 0.22 + Math.log10(currentQuantity + 1) / 3.4)),
      sourcePriceFields: {
        CurrentPrice: priceEx,
        CurrentQuantity: currentQuantity,
        UniqueItemId: item.UniqueItemId,
        ItemId: item.ItemId,
        IsChanceable: item.IsChanceable === undefined ? null : String(Boolean(item.IsChanceable)),
      },
      rawExcerpt: excerptJson({
        UniqueItemId: item.UniqueItemId,
        ItemId: item.ItemId,
        Text: item.Text,
        Name: item.Name,
        Type: item.Type,
        CategoryApiId: item.CategoryApiId,
        IconUrl: metadata.iconUrl,
        CurrentPrice: item.CurrentPrice,
        CurrentQuantity: item.CurrentQuantity,
      }),
      history: history.history,
    },
    skippedHistoryPoints: history.skipped,
    skippedMetadataFields: metadata.skippedFields,
    skippedQuantityFields: quantity.skipped,
  };
}

function edgeFromPair(
  pair: ScoutSnapshotPair,
  rates: ScoutPairRates,
  context: SourceContext,
  capturedAt: string,
  direction: "one-to-two" | "two-to-one",
): { edge: ExchangeRateEdge; skippedLiquidityFields: number } | null {
  const from = direction === "one-to-two" ? pair.CurrencyOne : pair.CurrencyTwo;
  const to = direction === "one-to-two" ? pair.CurrencyTwo : pair.CurrencyOne;
  const fromPriceEx = direction === "one-to-two" ? rates.onePriceEx : rates.twoPriceEx;
  const toPriceEx = direction === "one-to-two" ? rates.twoPriceEx : rates.onePriceEx;
  if (!from || !to || fromPriceEx === undefined || toPriceEx === undefined) {
    return null;
  }
  const fromMetadata = normalizeItemMetadata(from, "currency");
  const toMetadata = normalizeItemMetadata(to, "currency");
  const liquidity = normalizedPairLiquidity(pair);
  const volumeEx = liquidity.volume ?? 0;
  const rate = (fromPriceEx / toPriceEx) * 0.995;
  return {
    edge: {
      sourceId: "poe2scout",
      league: context.league,
      realm: context.realm,
      capturedAt,
      fromAssetId: from.ApiId,
      fromAssetName: from.Text,
      fromCategory: from.CategoryApiId,
      fromSubcategory: fromMetadata.baseType,
      fromIconUrl: fromMetadata.iconUrl,
      fromMetadata: fromMetadata.metadata,
      toAssetId: to.ApiId,
      toAssetName: to.Text,
      toCategory: to.CategoryApiId,
      toSubcategory: toMetadata.baseType,
      toIconUrl: toMetadata.iconUrl,
      toMetadata: toMetadata.metadata,
      rate,
      fromPriceEx,
      toPriceEx,
      volumeEx: liquidity.volume,
      stock: liquidity.stock,
      confidence: Math.max(0.2, Math.min(0.95, 0.4 + Math.log10(volumeEx + 1) / 5)),
    },
    skippedLiquidityFields: liquidity.skippedFields,
  };
}

async function fetchLeagueInfo(context: SourceContext): Promise<{ league?: ScoutLeague; sample?: RawSample; error?: string }> {
  const result = await fetchJson<ScoutLeague[]>(`${BASE_URL}/${encodeURIComponent(context.realm)}/Leagues`);
  const sample = rawSampleFromFetch("poe2scout", result, context.capturedAt);
  if (!result.ok || !result.data) {
    return { sample, error: result.errorMessage || "League endpoint failed" };
  }
  const leagues = expectedRecordArray<ScoutLeague>(result.data);
  if (leagues.malformed) {
    return { sample, error: "League endpoint returned a non-array response." };
  }
  return {
    league: leagues.items.find((league) => league.Value === context.league) ?? leagues.items.find((league) => league.IsCurrent),
    sample,
  };
}

async function fetchMarketCategories(context: SourceContext): Promise<{
  currencyCategories: string[];
  uniqueCategories: string[];
  notes: string[];
  sample?: RawSample;
  error?: string;
}> {
  const result = await fetchJson<ScoutCategoryListResponse>(apiUrl(context, "/Items/Categories"));
  const sample = rawSampleFromFetch("poe2scout", result, context.capturedAt);
  if (!result.ok || !result.data) {
    return {
      currencyCategories: [...FALLBACK_POE2SCOUT_CURRENCY_CATEGORIES],
      uniqueCategories: [...FALLBACK_POE2SCOUT_UNIQUE_CATEGORIES],
      notes: [],
      sample,
      error: result.errorMessage || "Items categories endpoint failed",
    };
  }
  const notes: string[] = [];
  const currencyDiscovery = categoryApiIds(result.data.CurrencyCategories);
  const uniqueDiscovery = categoryApiIds(result.data.UniqueCategories);
  if (currencyDiscovery.malformed) {
    notes.push("POE2 Scout categories response had a non-array CurrencyCategories field.");
  }
  if (uniqueDiscovery.malformed) {
    notes.push("POE2 Scout categories response had a non-array UniqueCategories field.");
  }
  if (currencyDiscovery.ignored > 0) {
    notes.push(`POE2 Scout ignored ${currencyDiscovery.ignored} currency category rows without usable ApiId values.`);
  }
  if (currencyDiscovery.duplicates > 0) {
    notes.push(`POE2 Scout collapsed ${currencyDiscovery.duplicates} duplicate currency category ApiId values.`);
  }
  if (uniqueDiscovery.ignored > 0) {
    notes.push(`POE2 Scout ignored ${uniqueDiscovery.ignored} unique category rows without usable ApiId values.`);
  }
  if (uniqueDiscovery.duplicates > 0) {
    notes.push(`POE2 Scout collapsed ${uniqueDiscovery.duplicates} duplicate unique category ApiId values.`);
  }
  if (!currencyDiscovery.values.length) {
    notes.push(`POE2 Scout categories response had no usable currency category ApiId values; falling back to ${FALLBACK_POE2SCOUT_CURRENCY_CATEGORIES.length} built-in currency categories.`);
  }
  if (!uniqueDiscovery.values.length) {
    notes.push(`POE2 Scout categories response had no usable unique category ApiId values; falling back to ${FALLBACK_POE2SCOUT_UNIQUE_CATEGORIES.length} built-in unique categories.`);
  }
  return {
    currencyCategories: currencyDiscovery.values.length ? currencyDiscovery.values : [...FALLBACK_POE2SCOUT_CURRENCY_CATEGORIES],
    uniqueCategories: uniqueDiscovery.values.length ? uniqueDiscovery.values : [...FALLBACK_POE2SCOUT_UNIQUE_CATEGORIES],
    notes,
    sample,
  };
}

export const poe2ScoutAdapter: SourceAdapter = {
  id: "poe2scout",

  async validate(context: SourceContext): Promise<SourceHealth> {
    const league = await fetchLeagueInfo(context);
    if (league.error || !league.league) {
      return makeHealth(context, "down", 0, `${BASE_URL}/${context.realm}/Leagues`, league.error || "League not found");
    }
    const categories = await fetchMarketCategories(context);
    if (categories.error) {
      return makeHealth(context, "degraded", 0, apiUrl(context, "/Items/Categories"), categories.error);
    }
    const categoryUrl = apiUrl(context, `/Currencies/ByCategory?Category=${encodeURIComponent(categories.currencyCategories[0] ?? "currency")}&PerPage=5`);
    const category = await fetchJson<ScoutCategoryResponse>(categoryUrl);
    if (!category.ok || !category.data) {
      return makeHealth(context, "degraded", 0, categoryUrl, category.errorMessage || "Category endpoint failed");
    }
    const validationItems = expectedRecordArray<ScoutCurrencyItem>(category.data.Items);
    if (validationItems.malformed) {
      return makeHealth(context, "degraded", categories.uniqueCategories.length, categoryUrl, "Category endpoint returned a non-array Items field.");
    }
    const pairUrl = apiUrl(context, "/SnapshotPairs");
    const pairResult = await fetchJson<ScoutSnapshotPair[]>(pairUrl);
    const sampleItemCount = validationItems.items.length + categories.uniqueCategories.length;
    if (!pairResult.ok || !pairResult.data) {
      return makeHealth(context, "degraded", sampleItemCount, pairUrl, pairResult.errorMessage || "SnapshotPairs endpoint failed");
    }
    const pairRows = expectedRecordArray<ScoutSnapshotPair>(pairResult.data);
    if (pairRows.malformed) {
      return makeHealth(context, "degraded", sampleItemCount, pairUrl, "SnapshotPairs endpoint returned a non-array response.");
    }
    if (!pairRows.items.length) {
      return makeHealth(context, "degraded", sampleItemCount, pairUrl, "SnapshotPairs endpoint returned no exchange pair rows.");
    }
    return makeHealth(context, "ok", sampleItemCount + pairRows.items.length, pairUrl);
  },

  async refresh(context: SourceContext): Promise<SourceRefreshResult> {
    const rawSamples: RawSample[] = [];
    const snapshots: MarketSnapshot[] = [];
    const exchangeEdges: ExchangeRateEdge[] = [];
    const notes: string[] = [];
    let skippedCurrencyItems = 0;
    let skippedUniqueItems = 0;
    let skippedHistoryPoints = 0;
    let skippedMetadataFields = 0;
    let skippedQuantityFields = 0;
    let skippedExchangeRateFields = 0;
    let skippedExchangeLiquidityFields = 0;
    let collapsedDuplicateExchangeEdges = 0;
    let skippedSnapshotPairs = 0;
    const leagueInfo = await fetchLeagueInfo(context);
    if (leagueInfo.sample) {
      rawSamples.push(leagueInfo.sample);
    }

    if (leagueInfo.error || !leagueInfo.league) {
      return {
        health: makeHealth(context, "down", 0, `${BASE_URL}/${context.realm}/Leagues`, leagueInfo.error || "League not found"),
        snapshots,
        exchangeEdges,
        recipes: [],
        rawSamples,
        notes: ["POE2 Scout league endpoint unavailable."],
      };
    }

    const marketCategories = await fetchMarketCategories(context);
    if (marketCategories.sample) {
      rawSamples.push(marketCategories.sample);
    }
    if (marketCategories.error) {
      notes.push(`POE2 Scout categories failed: ${marketCategories.error}; falling back to ${marketCategories.currencyCategories.length} built-in currency categories and ${marketCategories.uniqueCategories.length} built-in unique categories.`);
    }
    notes.push(...marketCategories.notes);

    for (const category of marketCategories.currencyCategories) {
      let page = 1;
      let pages = 1;
      while (page <= pages) {
        const url = apiUrl(context, `/Currencies/ByCategory?Category=${encodeURIComponent(category)}&Page=${page}&PerPage=250`);
        const result = await fetchJson<ScoutCategoryResponse>(url);
        rawSamples.push(rawSampleFromFetch("poe2scout", result, context.capturedAt));
        if (!result.ok || !result.data) {
          notes.push(`POE2 Scout category ${category} page ${page} failed: ${result.errorMessage || "unknown error"}`);
          break;
        }
        pages = Math.max(1, Math.min(25, Number(result.data.Pages) || 1));
        const items = expectedRecordArray<ScoutCurrencyItem>(result.data.Items);
        if (items.malformed) {
          notes.push(`POE2 Scout category ${category} page ${page} returned a non-array Items field; skipped page.`);
          break;
        }
        skippedCurrencyItems += items.ignoredRows;
        for (const item of items.items) {
          const normalized = toSnapshot(
            item,
            context,
            context.capturedAt,
            leagueInfo.league.DivinePrice,
            leagueInfo.league.ChaosDivinePrice,
          );
          if (normalized) {
            snapshots.push(normalized.snapshot);
            skippedHistoryPoints += normalized.skippedHistoryPoints;
            skippedMetadataFields += normalized.skippedMetadataFields;
            skippedQuantityFields += normalized.skippedQuantityFields;
          } else {
            skippedCurrencyItems += 1;
          }
        }
        page += 1;
      }
    }

    for (const category of marketCategories.uniqueCategories) {
      let page = 1;
      let pages = 1;
      while (page <= pages) {
        const url = apiUrl(context, `/Uniques/ByCategory?Category=${encodeURIComponent(category)}&Page=${page}&PerPage=250`);
        const result = await fetchJson<ScoutUniqueCategoryResponse>(url);
        rawSamples.push(rawSampleFromFetch("poe2scout", result, context.capturedAt));
        if (!result.ok || !result.data) {
          notes.push(`POE2 Scout unique category ${category} page ${page} failed: ${result.errorMessage || "unknown error"}`);
          break;
        }
        pages = Math.max(1, Math.min(25, Number(result.data.Pages) || 1));
        const items = expectedRecordArray<ScoutUniqueItem>(result.data.Items);
        if (items.malformed) {
          notes.push(`POE2 Scout unique category ${category} page ${page} returned a non-array Items field; skipped page.`);
          break;
        }
        skippedUniqueItems += items.ignoredRows;
        for (const item of items.items) {
          const normalized = toUniqueSnapshot(
            item,
            context,
            context.capturedAt,
            leagueInfo.league.DivinePrice,
            leagueInfo.league.ChaosDivinePrice,
          );
          if (normalized) {
            snapshots.push(normalized.snapshot);
            skippedHistoryPoints += normalized.skippedHistoryPoints;
            skippedMetadataFields += normalized.skippedMetadataFields;
            skippedQuantityFields += normalized.skippedQuantityFields;
          } else {
            skippedUniqueItems += 1;
          }
        }
        page += 1;
      }
    }

    const pairUrl = apiUrl(context, "/SnapshotPairs");
    const pairResult = await fetchJson<ScoutSnapshotPair[]>(pairUrl);
    rawSamples.push(rawSampleFromFetch("poe2scout", pairResult, context.capturedAt));
    if (pairResult.ok && pairResult.data) {
      const pairRows = expectedRecordArray<ScoutSnapshotPair>(pairResult.data);
      if (pairRows.malformed) {
        notes.push("POE2 Scout snapshot pairs endpoint returned a non-array response; skipped exchange pairs.");
      }
      skippedSnapshotPairs += pairRows.ignoredRows;
      const pairs = [...pairRows.items]
        .sort((a, b) => (normalizedPairLiquidity(b).volume ?? 0) - (normalizedPairLiquidity(a).volume ?? 0));
      for (const pair of pairs) {
        const rates = normalizedPairRates(pair);
        skippedExchangeRateFields += rates.skippedFields;
        const forward = edgeFromPair(pair, rates, context, context.capturedAt, "one-to-two");
        const reverse = edgeFromPair(pair, rates, context, context.capturedAt, "two-to-one");
        if (forward) {
          exchangeEdges.push(forward.edge);
        }
        if (reverse) {
          exchangeEdges.push(reverse.edge);
        }
        if (forward || reverse) {
          skippedExchangeLiquidityFields += (forward ?? reverse)?.skippedLiquidityFields ?? 0;
        }
        if (!forward && !reverse) {
          skippedSnapshotPairs += 1;
        }
      }
      const deduped = dedupeExchangeEdges(exchangeEdges);
      collapsedDuplicateExchangeEdges = deduped.collapsed;
      exchangeEdges.splice(0, exchangeEdges.length, ...deduped.edges);
    } else {
      notes.push(`POE2 Scout snapshot pairs failed: ${pairResult.errorMessage || "unknown error"}`);
    }

    if (skippedCurrencyItems > 0) {
      notes.push(`POE2 Scout skipped ${skippedCurrencyItems} currency items with missing or non-positive prices.`);
    }
    if (skippedUniqueItems > 0) {
      notes.push(`POE2 Scout skipped ${skippedUniqueItems} unique items with missing or non-positive prices.`);
    }
    if (skippedHistoryPoints > 0) {
      notes.push(`POE2 Scout skipped ${skippedHistoryPoints} history points with missing times, invalid times, or non-positive prices.`);
    }
    if (skippedMetadataFields > 0) {
      notes.push(`POE2 Scout ignored ${skippedMetadataFields} item metadata fields with unusable icon, text, stack size, or effect values.`);
    }
    if (skippedQuantityFields > 0) {
      notes.push(`POE2 Scout ignored ${skippedQuantityFields} item quantity fields with invalid or negative current quantity values.`);
    }
    if (skippedExchangeRateFields > 0) {
      notes.push(`POE2 Scout skipped ${skippedExchangeRateFields} snapshot pair rate fields with missing, blank, invalid, or non-positive relative prices.`);
    }
    if (skippedExchangeLiquidityFields > 0) {
      notes.push(`POE2 Scout ignored ${skippedExchangeLiquidityFields} exchange liquidity fields with invalid or negative volume or stock values.`);
    }
    if (collapsedDuplicateExchangeEdges > 0) {
      notes.push(`POE2 Scout collapsed ${collapsedDuplicateExchangeEdges} duplicate directed exchange edges after selecting the strongest liquidity candidate.`);
    }
    if (skippedSnapshotPairs > 0) {
      notes.push(`POE2 Scout skipped ${skippedSnapshotPairs} snapshot pairs with missing currencies or invalid relative prices.`);
    }

    const status = snapshots.length > 0 ? (notes.length ? "degraded" : "ok") : "down";
    return {
      health: makeHealth(context, status, snapshots.length, apiUrl(context, "/Currencies/ByCategory"), notes.join("; ") || undefined),
      snapshots,
      exchangeEdges,
      recipes: [],
      rawSamples,
      notes,
    };
  },
};
