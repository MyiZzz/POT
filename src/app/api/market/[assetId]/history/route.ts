import { NextRequest, NextResponse } from "next/server";
import { apiReportFormat, apiReportResponse, unknownApiReportFormat } from "@/app/api/reportFormat";
import { buildAssetResearch } from "@/lib/market/assetResearch";
import { getMarketBrowserData } from "@/lib/market/browser";
import { decodeMarketAssetId } from "@/lib/market/navigation";
import { assetHistoryCsv, assetNotFoundCsv } from "@/lib/reports/csv";
import { assetHistoryMarkdown, assetHistoryNotFoundMarkdown } from "@/lib/reports/markdown";

function historyFilename(assetName: string, extension: "md" | "csv"): string {
  const slug = assetName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `${slug || "asset"}-history.${extension}`;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  const requestedFormat = request.nextUrl.searchParams.get("format");
  const format = apiReportFormat(requestedFormat);
  if (!format) {
    return unknownApiReportFormat(requestedFormat);
  }
  const decodedAssetId = decodeMarketAssetId(assetId);
  const asset = decodedAssetId === null
    ? null
    : buildAssetResearch((await getMarketBrowserData()).state, decodedAssetId);
  if (!asset) {
    if (format === "markdown") {
      return apiReportResponse(assetHistoryNotFoundMarkdown(assetId), "asset-history-not-found.md", 404);
    }
    if (format === "csv") {
      return apiReportResponse(assetNotFoundCsv(assetId), "asset-history-not-found.csv", 404);
    }
    return NextResponse.json({ ok: false, error: "Asset not found." }, { status: 404 });
  }

  if (format === "markdown") {
    return apiReportResponse(assetHistoryMarkdown(asset), historyFilename(asset.assetName, "md"));
  }

  if (format === "csv") {
    return apiReportResponse(assetHistoryCsv(asset), historyFilename(asset.assetName, "csv"));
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
