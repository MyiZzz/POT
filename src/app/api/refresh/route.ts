import { NextResponse } from "next/server";
import { refreshMarketCache } from "@/lib/refresh/marketCache";

export async function POST() {
  const result = await refreshMarketCache({ allowFixtureFallback: true, includeBacktest: true });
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
    persistence: result.persistence,
    manualOnly: true,
  });
}
