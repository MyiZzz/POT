import { NextRequest, NextResponse } from "next/server";
import { apiReportFormat, unknownApiReportFormat } from "@/app/api/reportFormat";
import { buildAssetResearch } from "@/lib/market/assetResearch";
import { getMarketBrowserData } from "@/lib/market/browser";
import { assetHistoryCsv, assetHistoryNotFoundCsv } from "@/lib/reports/csv";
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
  const { state } = await getMarketBrowserData();
  const asset = buildAssetResearch(state, decodeURIComponent(assetId));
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
