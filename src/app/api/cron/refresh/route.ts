import { NextRequest, NextResponse } from "next/server";
import { refreshMarketCache } from "@/lib/refresh/marketCache";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const configuredSecret = process.env.CRON_SECRET ?? process.env.POE2ARB_REFRESH_SECRET;
  const authorization = request.headers.get("authorization");
  const bearerSecret = authorization?.startsWith("Bearer ") ? authorization.slice("Bearer ".length) : null;
  const providedSecret = bearerSecret ?? request.nextUrl.searchParams.get("secret") ?? request.headers.get("x-refresh-secret");
  if (configuredSecret && providedSecret !== configuredSecret) {
    return NextResponse.json({ ok: false, error: "Unauthorized refresh secret." }, { status: 401 });
  }
  if (!configuredSecret && process.env.VERCEL_ENV === "production") {
    return NextResponse.json({ ok: false, error: "CRON_SECRET is required in production." }, { status: 503 });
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
