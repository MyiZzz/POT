import { NextRequest, NextResponse } from "next/server";
import { buildQuantSignalReport } from "@/lib/quant/signals";
import { filterQuantSignalReport, MAX_QUANT_VIEW_SOURCE_SIGNALS, parseQuantSignalFilters } from "@/lib/quant/view";
import { loadMarketState } from "@/lib/storage";

export async function GET(request: NextRequest) {
  const state = await loadMarketState(true);
  const filters = parseQuantSignalFilters(Object.fromEntries(request.nextUrl.searchParams));
  const sourceReport = buildQuantSignalReport(state, { top: MAX_QUANT_VIEW_SOURCE_SIGNALS });
  return NextResponse.json(filterQuantSignalReport(sourceReport, filters));
}
