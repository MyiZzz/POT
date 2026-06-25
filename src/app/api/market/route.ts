import { NextRequest, NextResponse } from "next/server";
import { apiReportFormat, unknownApiReportFormat } from "@/app/api/reportFormat";
import { filterMarketAssets, getMarketBrowserData, parseMarketPriceUnit, parseMarketSortKey, sortMarketAssets } from "@/lib/market/browser";
import { marketAssetsCsv } from "@/lib/reports/csv";
import { marketAssetsMarkdown } from "@/lib/reports/markdown";

export async function GET(request: NextRequest) {
  const requestedFormat = request.nextUrl.searchParams.get("format");
  const format = apiReportFormat(requestedFormat);
  if (!format) {
    return unknownApiReportFormat(requestedFormat);
  }
  const { assets, categories, state } = await getMarketBrowserData();
  const category = request.nextUrl.searchParams.get("category") ?? undefined;
  const query = request.nextUrl.searchParams.get("q") ?? undefined;
  const unit = parseMarketPriceUnit(request.nextUrl.searchParams.get("unit") ?? undefined);
  const sort = parseMarketSortKey(request.nextUrl.searchParams.get("sort") ?? undefined);
  const filteredAssets = filterMarketAssets(assets, { category, query });
  const returnedAssets = sortMarketAssets(filteredAssets, sort, unit);

  if (format === "markdown") {
    return new NextResponse(marketAssetsMarkdown({
      refreshedAt: state.refreshedAt,
      league: state.league,
      realm: state.realm,
      categories,
      assets: returnedAssets,
      filters: { category, query, sort, unit },
    }), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": "attachment; filename=\"market-assets.md\"",
      },
    });
  }

  if (format === "csv") {
    return new NextResponse(marketAssetsCsv(returnedAssets, { sort, unit }), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": "attachment; filename=\"market-assets.csv\"",
      },
    });
  }

  return NextResponse.json({
    ok: true,
    refreshedAt: state.refreshedAt,
    league: state.league,
    realm: state.realm,
    filters: {
      category: category ?? null,
      query: query ?? null,
      unit,
      sort,
    },
    counts: {
      totalAssets: assets.length,
      filteredAssets: filteredAssets.length,
      categories: categories.length,
    },
    categories,
    assets: returnedAssets,
  });
}
