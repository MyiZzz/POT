import { NextRequest, NextResponse } from "next/server";
import { buildAssetResearch } from "@/lib/market/assetResearch";
import { getMarketBrowserData } from "@/lib/market/browser";
import { assetHistoryCsv, assetHistoryNotFoundCsv } from "@/lib/reports/csv";
import { assetHistoryMarkdown, assetHistoryNotFoundMarkdown } from "@/lib/reports/markdown";

function parseHistoryFormat(value: string | null): "json" | "markdown" | "csv" {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "markdown" || normalized === "md") {
    return "markdown";
  }
  return normalized === "csv" ? "csv" : "json";
}

function historyFilename(assetName: string, extension: "md" | "csv"): string {
  const slug = assetName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `${slug || "asset"}-history.${extension}`;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  const { state } = await getMarketBrowserData();
  const asset = buildAssetResearch(state, decodeURIComponent(assetId));
  const format = parseHistoryFormat(request.nextUrl.searchParams.get("format"));
  if (!asset) {
    if (format === "markdown") {
      return new NextResponse(assetHistoryNotFoundMarkdown(assetId), {
        status: 404,
        headers: {
          "content-type": "text/markdown; charset=utf-8",
          "content-disposition": "attachment; filename=\"asset-history-not-found.md\"",
        },
      });
    }
    if (format === "csv") {
      return new NextResponse(assetHistoryNotFoundCsv(assetId), {
        status: 404,
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": "attachment; filename=\"asset-history-not-found.csv\"",
        },
      });
    }
    return NextResponse.json({ ok: false, error: "Asset not found." }, { status: 404 });
  }

  if (format === "markdown") {
    return new NextResponse(assetHistoryMarkdown(asset), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": `attachment; filename="${historyFilename(asset.assetName, "md")}"`,
      },
    });
  }

  if (format === "csv") {
    return new NextResponse(assetHistoryCsv(asset), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="${historyFilename(asset.assetName, "csv")}"`,
      },
    });
  }

  return NextResponse.json({
    ok: true,
    asset: {
      assetKey: asset.assetKey,
      assetName: asset.assetName,
      category: asset.category,
      latestCapturedAt: asset.latestCapturedAt,
    },
    hourly: asset.history,
    dailyOhlc: asset.dailyOhlcHistory,
    volume: asset.volumeHistory,
  });
}
