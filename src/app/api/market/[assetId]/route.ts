import { NextRequest, NextResponse } from "next/server";
import { buildAssetResearch } from "@/lib/market/assetResearch";
import { getMarketBrowserData } from "@/lib/market/browser";
import { assetResearchMarkdown } from "@/lib/reports/markdown";

function parseMarketAssetFormat(value: string | null): "json" | "markdown" {
  const normalized = value?.trim().toLowerCase();
  return normalized === "markdown" || normalized === "md" ? "markdown" : "json";
}

function markdownFilename(assetName: string): string {
  const slug = assetName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `${slug || "asset"}-research.md`;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  const { state } = await getMarketBrowserData();
  const detail = buildAssetResearch(state, decodeURIComponent(assetId));
  if (!detail) {
    return NextResponse.json({ ok: false, error: "Asset not found." }, { status: 404 });
  }
  if (parseMarketAssetFormat(request.nextUrl.searchParams.get("format")) === "markdown") {
    return new NextResponse(assetResearchMarkdown(detail), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": `attachment; filename="${markdownFilename(detail.assetName)}"`,
      },
    });
  }
  return NextResponse.json({ ok: true, asset: detail });
}
