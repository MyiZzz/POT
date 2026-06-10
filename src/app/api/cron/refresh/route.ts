import { NextRequest, NextResponse } from "next/server";
import { refreshMarketCache } from "@/lib/refresh/marketCache";
import { authorizeRefreshRequest } from "@/lib/refresh/auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const authorization = authorizeRefreshRequest(request);
  if (!authorization.ok) {
    return NextResponse.json({ ok: false, error: authorization.error }, { status: authorization.status });
  }

  const result = await refreshMarketCache({
    force: request.nextUrl.searchParams.get("force") === "1",
    allowFixtureFallback: true,
    includeBacktest: true,
    postgresPersistence: request.nextUrl.searchParams.get("persist") === "required" ? "required" : "auto",
    postgresPersistMode: "cron",
  });
  return NextResponse.json({
    ok: true,
    refreshed: result.refreshed,
    cacheStatus: result.cacheStatus,
    ageMinutes: result.ageMinutes,
    maxAgeMinutes: result.maxAgeMinutes,
    refreshedAt: result.state.refreshedAt,
    snapshotCount: result.state.snapshots.length,
    strategyCount: result.strategies.length,
    persistence: result.persistence,
    manualOnly: true,
  });
}
