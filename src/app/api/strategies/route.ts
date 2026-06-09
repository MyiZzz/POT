import { NextResponse } from "next/server";
import { runDryRun } from "@/lib/simulation/dryRun";
import { loadMarketState } from "@/lib/storage";
import {
  filterStrategiesForScanner,
  scannerStrategyFiltersFromParams,
  scannerStrategyLimitFromParams,
  scannerStrategyPoolFromParams,
} from "@/lib/strategies/strategyFilters";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const filters = scannerStrategyFiltersFromParams(params);
  const top = scannerStrategyLimitFromParams(params, 20);
  const pool = Math.max(top, scannerStrategyPoolFromParams(params, 250));
  const state = await loadMarketState(true);
  const minRoi = Math.min(0.03, filters.minRoiPct / 100);
  const minLiquidity = Math.min(10, filters.minLiquidityScore);
  const result = runDryRun(state, { top: pool, minRoi, minLiquidity });
  const filtered = filterStrategiesForScanner(result.strategies, filters).slice(0, top);

  return NextResponse.json({
    ...result,
    strategies: filtered,
    filters,
    candidateCount: result.strategies.length,
    filteredCount: filtered.length,
  });
}
