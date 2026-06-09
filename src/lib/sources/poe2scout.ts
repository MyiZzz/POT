import type { SourceAdapter, SourceContext, SourceRefreshResult } from "@/lib/sources/SourceAdapter";
import { excerptJson, fetchJson, rawSampleFromFetch } from "@/lib/sources/http";
import type { ExchangeRateEdge, MarketSnapshot, RawSample, SourceHealth } from "@/lib/types";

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
  CurrentQuantity?: number;
  PriceLogs?: { Price: number; Time: string; Quantity?: number }[];
};

type ScoutItemMetadata = {
  name?: string;
  base_type?: string;
  icon?: string;
  stack_size?: number;
  max_stack_size?: number;
  description?: string;
  effect?: string[];
};

type ScoutSnapshotPair = {
  Volume?: string;
  BaseCurrencyApiId?: string;
  BaseCurrencyText?: string;
  CurrencyOne?: ScoutCurrencyItem;
  CurrencyTwo?: ScoutCurrencyItem;
  CurrencyOneData?: ScoutPairSide;
  CurrencyTwoData?: ScoutPairSide;
};

type ScoutPairSide = {
  RelativePrice?: string;
  VolumeTraded?: number;
  HighestStock?: number;
};

const BASE_URL = "https://api.poe2scout.com/api";
const CATEGORIES = [
  "currency",
  "runes",
  "essences",
  "fragments",
  "delirium",
  "expedition",
  "verisium",
  "breach",
  "vaal",
];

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

function itemIconUrl(item: ScoutCurrencyItem): string | undefined {
  return cleanString(item.IconUrl) ?? cleanString(item.ItemMetadata?.icon);
}

function itemMetadata(item: ScoutCurrencyItem): Record<string, unknown> {
  return cleanRecord({
    currencyItemId: item.CurrencyItemId,
    itemId: item.ItemId,
    currencyCategoryId: item.CurrencyCategoryId,
    categoryApiId: item.CategoryApiId,
    metadataName: item.ItemMetadata?.name,
    baseType: item.ItemMetadata?.base_type,
    stackSize: item.ItemMetadata?.stack_size,
    maxStackSize: item.ItemMetadata?.max_stack_size,
    description: item.ItemMetadata?.description,
    effects: item.ItemMetadata?.effect,
    sourceIconUrl: item.IconUrl,
    metadataIconUrl: item.ItemMetadata?.icon,
  });
}

function toSnapshot(
  item: ScoutCurrencyItem,
  context: SourceContext,
  capturedAt: string,
  divinePrice?: number,
  chaosDivinePrice?: number,
): MarketSnapshot | null {
  const priceEx = Number(item.CurrentPrice);
  if (!Number.isFinite(priceEx) || priceEx <= 0) {
    return null;
  }
  const quantity = Number(item.CurrentQuantity ?? 0);
  const iconUrl = itemIconUrl(item);
  return {
    sourceId: "poe2scout",
    league: context.league,
    realm: context.realm,
    capturedAt,
    assetId: item.ApiId,
    assetName: item.Text,
    category: item.CategoryApiId,
    subcategory: cleanString(item.ItemMetadata?.base_type),
    iconUrl,
    metadata: itemMetadata(item),
    priceEx,
    priceDiv: divinePrice && divinePrice > 0 ? priceEx / divinePrice : undefined,
    priceChaos: divinePrice && chaosDivinePrice && chaosDivinePrice > 0 ? (priceEx / divinePrice) * chaosDivinePrice : undefined,
    volume24h: quantity > 0 ? quantity * priceEx : undefined,
    supply: quantity || undefined,
    demand: quantity ? Math.round(quantity * 0.7) : undefined,
    confidence: Math.max(0.15, Math.min(1, 0.28 + Math.log10(quantity + 1) / 3)),
    sourcePriceFields: {
      CurrentPrice: priceEx,
      CurrentQuantity: quantity,
      CurrencyItemId: item.CurrencyItemId,
      ItemId: item.ItemId,
      CurrencyCategoryId: item.CurrencyCategoryId ?? null,
    },
    rawExcerpt: excerptJson({
      ApiId: item.ApiId,
      Text: item.Text,
      CategoryApiId: item.CategoryApiId,
      CurrencyCategoryId: item.CurrencyCategoryId,
      IconUrl: iconUrl,
      CurrentPrice: item.CurrentPrice,
      CurrentQuantity: item.CurrentQuantity,
    }),
    history: item.PriceLogs?.filter((point) => point && Number.isFinite(Number(point.Price))).map((point) => ({
      time: point.Time,
      priceEx: Number(point.Price),
      quantity: point.Quantity,
    })),
  };
}

function edgeFromPair(
  pair: ScoutSnapshotPair,
  context: SourceContext,
  capturedAt: string,
  direction: "one-to-two" | "two-to-one",
): ExchangeRateEdge | null {
  const from = direction === "one-to-two" ? pair.CurrencyOne : pair.CurrencyTwo;
  const to = direction === "one-to-two" ? pair.CurrencyTwo : pair.CurrencyOne;
  const fromData = direction === "one-to-two" ? pair.CurrencyOneData : pair.CurrencyTwoData;
  const toData = direction === "one-to-two" ? pair.CurrencyTwoData : pair.CurrencyOneData;
  const fromPriceEx = Number(fromData?.RelativePrice);
  const toPriceEx = Number(toData?.RelativePrice);
  if (!from || !to || !Number.isFinite(fromPriceEx) || !Number.isFinite(toPriceEx) || fromPriceEx <= 0 || toPriceEx <= 0) {
    return null;
  }
  const rate = (fromPriceEx / toPriceEx) * 0.995;
  const volumeEx = Number(pair.Volume ?? 0);
  return {
    sourceId: "poe2scout",
    league: context.league,
    realm: context.realm,
    capturedAt,
    fromAssetId: from.ApiId,
    fromAssetName: from.Text,
    fromCategory: from.CategoryApiId,
    fromSubcategory: cleanString(from.ItemMetadata?.base_type),
    fromIconUrl: itemIconUrl(from),
    fromMetadata: itemMetadata(from),
    toAssetId: to.ApiId,
    toAssetName: to.Text,
    toCategory: to.CategoryApiId,
    toSubcategory: cleanString(to.ItemMetadata?.base_type),
    toIconUrl: itemIconUrl(to),
    toMetadata: itemMetadata(to),
    rate,
    fromPriceEx,
    toPriceEx,
    volumeEx: Number.isFinite(volumeEx) ? volumeEx : undefined,
    stock: Math.max(Number(fromData?.HighestStock ?? 0), Number(toData?.HighestStock ?? 0)) || undefined,
    confidence: Math.max(0.2, Math.min(0.95, 0.4 + Math.log10((volumeEx || 0) + 1) / 5)),
  };
}

async function fetchLeagueInfo(context: SourceContext): Promise<{ league?: ScoutLeague; sample?: RawSample; error?: string }> {
  const result = await fetchJson<ScoutLeague[]>(`${BASE_URL}/${encodeURIComponent(context.realm)}/Leagues`);
  const sample = rawSampleFromFetch("poe2scout", result, context.capturedAt);
  if (!result.ok || !result.data) {
    return { sample, error: result.errorMessage || "League endpoint failed" };
  }
  return {
    league: result.data.find((league) => league.Value === context.league) ?? result.data.find((league) => league.IsCurrent),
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
    const categoryUrl = apiUrl(context, "/Currencies/ByCategory?Category=currency&PerPage=5");
    const category = await fetchJson<ScoutCategoryResponse>(categoryUrl);
    if (!category.ok || !category.data) {
      return makeHealth(context, "degraded", 0, categoryUrl, category.errorMessage || "Category endpoint failed");
    }
    return makeHealth(context, "ok", category.data.Items?.length ?? 0, categoryUrl);
  },

  async refresh(context: SourceContext): Promise<SourceRefreshResult> {
    const rawSamples: RawSample[] = [];
    const snapshots: MarketSnapshot[] = [];
    const exchangeEdges: ExchangeRateEdge[] = [];
    const notes: string[] = [];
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

    for (const category of CATEGORIES) {
      const url = apiUrl(context, `/Currencies/ByCategory?Category=${encodeURIComponent(category)}&PerPage=250`);
      const result = await fetchJson<ScoutCategoryResponse>(url);
      rawSamples.push(rawSampleFromFetch("poe2scout", result, context.capturedAt));
      if (!result.ok || !result.data) {
        notes.push(`POE2 Scout category ${category} failed: ${result.errorMessage || "unknown error"}`);
        continue;
      }
      for (const item of result.data.Items ?? []) {
        const normalized = toSnapshot(
          item,
          context,
          context.capturedAt,
          leagueInfo.league.DivinePrice,
          leagueInfo.league.ChaosDivinePrice,
        );
        if (normalized) {
          snapshots.push(normalized);
        }
      }
    }

    const pairUrl = apiUrl(context, "/SnapshotPairs");
    const pairResult = await fetchJson<ScoutSnapshotPair[]>(pairUrl);
    rawSamples.push(rawSampleFromFetch("poe2scout", pairResult, context.capturedAt));
    if (pairResult.ok && pairResult.data) {
      const topPairs = [...pairResult.data]
        .sort((a, b) => Number(b.Volume ?? 0) - Number(a.Volume ?? 0))
        .slice(0, 700);
      for (const pair of topPairs) {
        const forward = edgeFromPair(pair, context, context.capturedAt, "one-to-two");
        const reverse = edgeFromPair(pair, context, context.capturedAt, "two-to-one");
        if (forward) {
          exchangeEdges.push(forward);
        }
        if (reverse) {
          exchangeEdges.push(reverse);
        }
      }
    } else {
      notes.push(`POE2 Scout snapshot pairs failed: ${pairResult.errorMessage || "unknown error"}`);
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
