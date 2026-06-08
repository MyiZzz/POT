import { NextRequest, NextResponse } from "next/server";
import { validateSources } from "@/lib/sources";
import { loadMarketState } from "@/lib/storage";

export async function GET(request: NextRequest) {
  if (request.nextUrl.searchParams.get("live") === "1") {
    return NextResponse.json(await validateSources());
  }
  const state = await loadMarketState(true);
  return NextResponse.json(state.sourceHealth);
}
