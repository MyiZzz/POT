import { NextRequest, NextResponse } from "next/server";
import { findMarketAssetDetail, getMarketBrowserData } from "@/lib/market/browser";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  const { state } = await getMarketBrowserData();
  const detail = findMarketAssetDetail(state, decodeURIComponent(assetId));
  if (!detail) {
    return NextResponse.json({ ok: false, error: "Asset not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, asset: detail });
}
