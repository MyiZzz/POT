import { NextRequest, NextResponse } from "next/server";
import { refreshMarketCache } from "@/lib/refresh/marketCache";
import { authorizeRefreshRequest } from "@/lib/refresh/auth";
import { refreshFailureResponse } from "@/lib/refresh/response";

export const dynamic = "force-dynamic";

function postgresPersistenceMode(value: string | null): "auto" | "required" | "disabled" {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "required") {
    return "required";
  }
  if (normalized === "disabled") {
    return "disabled";
  }
  return "auto";
}

export async function GET(request: NextRequest) {
  const authorization = authorizeRefreshRequest(request);
  if (!authorization.ok) {
    return NextResponse.json({ ok: false, error: authorization.error }, { status: authorization.status });
  }

  const postgresPersistence = postgresPersistenceMode(request.nextUrl.searchParams.get("persist"));
  const postgresRequired = postgresPersistence === "required";
  let result: Awaited<ReturnType<typeof refreshMarketCache>>;
  try {
    result = await refreshMarketCache({
      force: request.nextUrl.searchParams.get("force") === "1",
      allowFixtureFallback: true,
      includeBacktest: true,
      postgresPersistence,
      postgresPersistMode: "cron",
    });
  } catch (error) {
    return refreshFailureResponse(error, { postgresRequired });
  }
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
