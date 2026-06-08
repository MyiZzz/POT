import { NextRequest, NextResponse } from "next/server";
import { filterMarketAssets, getMarketBrowserData } from "@/lib/market/browser";

export async function GET(request: NextRequest) {
  const { assets, categories, state } = await getMarketBrowserData();
  const category = request.nextUrl.searchParams.get("category") ?? undefined;
  const query = request.nextUrl.searchParams.get("q") ?? undefined;
  return NextResponse.json({
    refreshedAt: state.refreshedAt,
    league: state.league,
    realm: state.realm,
    categories,
    assets: filterMarketAssets(assets, { category, query }),
  });
}
