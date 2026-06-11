import { NextResponse } from "next/server";
import { loadMarketState } from "@/lib/storage";
import { buildStrategyBenchmarkEvidence } from "@/lib/strategies/benchmarkEvidence";
import {
  scannerStrategyLimitFromParams,
  scannerStrategyPoolFromParams,
} from "@/lib/strategies/strategyFilters";

function numberParam(params: URLSearchParams, key: string, fallback: number): number {
  const raw = params.get(key);
  if (raw === null || raw.trim() === "") {
    return fallback;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const state = await loadMarketState(true);
  const minRoi = numberParam(params, "minRoi", 0.02);
  const minLiquidity = numberParam(params, "minLiquidity", 10);
  const report = buildStrategyBenchmarkEvidence(state, {
    top: scannerStrategyLimitFromParams(params, 50),
    minRoi,
    minLiquidity,
    includeBacktest: params.get("backtest") !== "false",
    backtestCapitalEx: numberParam(params, "capitalEx", 1000),
    backtestScanTop: scannerStrategyPoolFromParams(params, 50),
    backtestMaxTradesPerWindow: numberParam(params, "backtestMaxTrades", 5),
    backtestMaxTradesPerType: numberParam(params, "backtestMaxPerType", 1),
    minimumPersistenceWindows: numberParam(params, "minPersistenceWindows", 2),
  });

  return NextResponse.json({
    ok: true,
    report,
  });
}
