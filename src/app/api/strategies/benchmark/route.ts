import { NextResponse } from "next/server";
import { strategyBenchmarkCsv } from "@/lib/reports/benchmarkCsv";
import { strategyBenchmarkMarkdown } from "@/lib/reports/markdown";
import { loadMarketState } from "@/lib/storage";
import { buildStrategyBenchmarkEvidence } from "@/lib/strategies/benchmarkEvidence";
import {
  scannerStrategyGraphCapsFromParams,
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

function benchmarkFormat(value: string | null): "json" | "markdown" | "csv" {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "markdown" || normalized === "md") {
    return "markdown";
  }
  return normalized === "csv" ? "csv" : "json";
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const state = await loadMarketState(true);
  const format = benchmarkFormat(params.get("format"));
  const minRoi = numberParam(params, "minRoi", 0.02);
  const minLiquidity = numberParam(params, "minLiquidity", 10);
  const top = scannerStrategyLimitFromParams(params, 50);
  const pool = scannerStrategyPoolFromParams(params, Math.max(top, 250));
  const graphCaps = scannerStrategyGraphCapsFromParams(params);
  const report = buildStrategyBenchmarkEvidence(state, {
    top: pool,
    minRoi,
    minLiquidity,
    ...graphCaps,
    includeBacktest: params.get("backtest") !== "false",
    backtestCapitalEx: numberParam(params, "capitalEx", 1000),
    backtestScanTop: pool,
    backtestMaxTradesPerWindow: numberParam(params, "backtestMaxTrades", 5),
    backtestMaxTradesPerType: numberParam(params, "backtestMaxPerType", 1),
    minimumPersistenceWindows: numberParam(params, "minPersistenceWindows", 2),
  });

  if (format === "markdown") {
    return new NextResponse(strategyBenchmarkMarkdown(report), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": "attachment; filename=\"strategy-benchmark.md\"",
      },
    });
  }

  if (format === "csv") {
    return new NextResponse(strategyBenchmarkCsv(report), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": "attachment; filename=\"strategy-benchmark.csv\"",
      },
    });
  }

  return NextResponse.json({
    ok: true,
    report,
  });
}
