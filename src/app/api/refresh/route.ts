import { NextRequest, NextResponse } from "next/server";
import { refreshMarketCache } from "@/lib/refresh/marketCache";

export async function POST(request: NextRequest) {
  const force = request.nextUrl.searchParams.get("force") === "1";
  const result = await refreshMarketCache({ force, allowFixtureFallback: true, includeBacktest: true });
  return NextResponse.json({
    ok: true,
    refreshed: result.refreshed,
    cacheStatus: result.cacheStatus,
    ageMinutes: result.ageMinutes,
    maxAgeMinutes: result.maxAgeMinutes,
    refreshedAt: result.state.refreshedAt,
    snapshotCount: result.state.snapshots.length,
    edgeCount: result.state.exchangeEdges.length,
    strategyCount: result.strategies.length,
    manualOnly: false,
  });
}
