import { NextRequest, NextResponse } from "next/server";
import { buildQuantSignalReport } from "@/lib/quant/signals";
import { loadMarketState } from "@/lib/storage";

export async function GET(request: NextRequest) {
  const state = await loadMarketState(true);
  const top = Number(request.nextUrl.searchParams.get("top") ?? 120);
  const category = request.nextUrl.searchParams.get("category") ?? undefined;
  return NextResponse.json(buildQuantSignalReport(state, {
    top: Number.isFinite(top) ? top : 120,
    category,
  }));
}
