import type { Locale } from "@/lib/i18n";
import type { MarketPriceUnit, MarketSortKey } from "@/lib/market/browser";

export type MarketNavigationContext = {
  category?: string;
  locale: Locale;
  q?: string;
  sort?: MarketSortKey;
  unit: MarketPriceUnit;
};

function marketSearchParams(context: MarketNavigationContext): URLSearchParams {
  const search = new URLSearchParams();
  if (context.locale === "zh-Hant") {
    search.set("lang", "zh-Hant");
  }
  if (context.category) {
    search.set("category", context.category);
  }
  if (context.q) {
    search.set("q", context.q);
  }
  if (context.unit !== "ex") {
    search.set("unit", context.unit);
  }
  if (context.sort && context.sort !== "volume") {
    search.set("sort", context.sort);
  }
  return search;
}

export function marketHref(context: MarketNavigationContext): string {
  const query = marketSearchParams(context).toString();
  return `/market${query ? `?${query}` : ""}`;
}

export function marketApiHref(context: MarketNavigationContext, format: "csv" | "markdown"): string {
  const query = marketSearchParams(context);
  query.set("format", format);
  return `/api/market?${query.toString()}`;
}

export function marketAssetApiHref(assetKey: string, context: MarketNavigationContext, format: "csv" | "markdown"): string {
  const query = marketSearchParams(context);
  query.set("format", format);
  return `/api/market/${encodeURIComponent(assetKey)}?${query.toString()}`;
}

export function marketAssetHistoryApiHref(assetKey: string, context: MarketNavigationContext, format: "csv" | "markdown"): string {
  const query = marketSearchParams(context);
  query.set("format", format);
  return `/api/market/${encodeURIComponent(assetKey)}/history?${query.toString()}`;
}

export function marketAssetHref(assetKey: string, context: MarketNavigationContext): string {
  const query = marketSearchParams(context).toString();
  return `/market/${encodeURIComponent(assetKey)}${query ? `?${query}` : ""}`;
}

export function decodeMarketAssetId(rawAssetId: string): string | null {
  try {
    return decodeURIComponent(rawAssetId);
  } catch (error) {
    if (error instanceof URIError) {
      return null;
    }
    throw error;
  }
}
