import { NextRequest, NextResponse } from "next/server";
import { authorizeRefreshRequest } from "@/lib/refresh/auth";
import { refreshMarketCache } from "@/lib/refresh/marketCache";
import { refreshFailureResponse, refreshSuccessResponse } from "@/lib/refresh/response";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const authorization = authorizeRefreshRequest(request);
  if (!authorization.ok) {
    return NextResponse.json({ ok: false, error: authorization.error }, { status: authorization.status });
  }

  let result: Awaited<ReturnType<typeof refreshMarketCache>>;
  try {
    result = await refreshMarketCache({ allowFixtureFallback: true, includeBacktest: true });
  } catch (error) {
    return refreshFailureResponse(error, { postgresRequired: false });
  }
  return refreshSuccessResponse(result, result.state.exchangeEdges.length);
}
