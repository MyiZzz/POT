import { NextResponse } from "next/server";
import { runDryRun } from "@/lib/simulation/dryRun";
import { loadMarketState } from "@/lib/storage";

export async function GET() {
  const state = await loadMarketState(true);
  return NextResponse.json(runDryRun(state, { top: 20, minRoi: 0.03, minLiquidity: 10 }));
}
