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

function boundedNumberParam(params: URLSearchParams, key: string, fallback: number, min: number, max: number, integer = false): number {
  const bounded = Math.min(max, Math.max(min, numberParam(params, key, fallback)));
  return integer ? Math.round(bounded) : bounded;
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
  const minRoi = boundedNumberParam(params, "minRoi", 0.02, 0, 5);
  const minLiquidity = boundedNumberParam(params, "minLiquidity", 10, 0, 100);
  const top = scannerStrategyLimitFromParams(params, 50);
  const pool = params.has("pool") ? scannerStrategyPoolFromParams(params, Math.max(top, 250)) : top;
  const graphCaps = scannerStrategyGraphCapsFromParams(params);
  const report = buildStrategyBenchmarkEvidence(state, {
    top: pool,
    minRoi,
    minLiquidity,
    ...graphCaps,
    includeBacktest: params.get("backtest") !== "false",
    backtestCapitalEx: boundedNumberParam(params, "capitalEx", 1000, 1, 1_000_000),
    backtestScanTop: pool,
    backtestMaxTradesPerWindow: boundedNumberParam(params, "backtestMaxTrades", 5, 1, 50, true),
    backtestMaxTradesPerType: boundedNumberParam(params, "backtestMaxPerType", 1, 1, 10, true),
    minimumPersistenceWindows: boundedNumberParam(params, "minPersistenceWindows", 2, 1, 50, true),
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
