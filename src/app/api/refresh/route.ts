import { NextRequest, NextResponse } from "next/server";
import { authorizeRefreshRequest } from "@/lib/refresh/auth";
import { refreshMarketCache } from "@/lib/refresh/marketCache";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const authorization = authorizeRefreshRequest(request);
  if (!authorization.ok) {
    return NextResponse.json({ ok: false, error: authorization.error }, { status: authorization.status });
  }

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
