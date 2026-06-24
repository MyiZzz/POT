import { NextRequest, NextResponse } from "next/server";
import { buildAssetResearch } from "@/lib/market/assetResearch";
import { getMarketBrowserData } from "@/lib/market/browser";
import { assetResearchCsv, assetResearchNotFoundCsv } from "@/lib/reports/csv";
import { assetResearchMarkdown, assetResearchNotFoundMarkdown } from "@/lib/reports/markdown";

function parseMarketAssetFormat(value: string | null): "json" | "markdown" | "csv" {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "markdown" || normalized === "md") {
    return "markdown";
  }
  return normalized === "csv" ? "csv" : "json";
}

function assetResearchFilename(assetName: string, extension: "csv" | "md"): string {
  const slug = assetName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `${slug || "asset"}-research.${extension}`;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  const format = parseMarketAssetFormat(request.nextUrl.searchParams.get("format"));
  const { state } = await getMarketBrowserData();
  const detail = buildAssetResearch(state, decodeURIComponent(assetId));
  if (!detail) {
    if (format === "markdown") {
      return new NextResponse(assetResearchNotFoundMarkdown(assetId), {
        status: 404,
        headers: {
          "content-type": "text/markdown; charset=utf-8",
          "content-disposition": "attachment; filename=\"asset-research-not-found.md\"",
        },
      });
    }
    if (format === "csv") {
      return new NextResponse(assetResearchNotFoundCsv(assetId), {
        status: 404,
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": "attachment; filename=\"asset-research-not-found.csv\"",
        },
      });
    }
    return NextResponse.json({ ok: false, error: "Asset not found." }, { status: 404 });
  }
  if (format === "markdown") {
    return new NextResponse(assetResearchMarkdown(detail), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": `attachment; filename="${assetResearchFilename(detail.assetName, "md")}"`,
      },
    });
  }
  if (format === "csv") {
    return new NextResponse(assetResearchCsv(detail), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="${assetResearchFilename(detail.assetName, "csv")}"`,
      },
    });
  }
  return NextResponse.json({ ok: true, asset: detail });
}
