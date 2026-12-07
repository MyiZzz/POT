import { NextRequest, NextResponse } from "next/server";
import { apiReportFormat, apiReportResponse, unknownApiReportFormat } from "@/app/api/reportFormat";
import { buildAssetResearch } from "@/lib/market/assetResearch";
import { getMarketBrowserData } from "@/lib/market/browser";
import { decodeMarketAssetId } from "@/lib/market/navigation";
import { assetNotFoundCsv, assetResearchCsv } from "@/lib/reports/csv";
import { assetResearchMarkdown, assetResearchNotFoundMarkdown } from "@/lib/reports/markdown";

function assetResearchFilename(assetName: string, extension: "csv" | "md"): string {
  const slug = assetName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `${slug || "asset"}-research.${extension}`;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  const requestedFormat = request.nextUrl.searchParams.get("format");
  const format = apiReportFormat(requestedFormat);
  if (!format) {
    return unknownApiReportFormat(requestedFormat);
  }
  const decodedAssetId = decodeMarketAssetId(assetId);
  const detail = decodedAssetId === null
    ? null
    : buildAssetResearch((await getMarketBrowserData()).state, decodedAssetId);
  if (!detail) {
    if (format === "markdown") {
      return apiReportResponse(assetResearchNotFoundMarkdown(assetId), "asset-research-not-found.md", 404);
    }
    if (format === "csv") {
      return apiReportResponse(assetNotFoundCsv(assetId), "asset-research-not-found.csv", 404);
    }
    return NextResponse.json({ ok: false, error: "Asset not found." }, { status: 404 });
  }
  if (format === "markdown") {
    return apiReportResponse(assetResearchMarkdown(detail), assetResearchFilename(detail.assetName, "md"));
  }
  if (format === "csv") {
    return apiReportResponse(assetResearchCsv(detail), assetResearchFilename(detail.assetName, "csv"));
  }
  return NextResponse.json({ ok: true, asset: detail });
}
