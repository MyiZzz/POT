import { NextRequest, NextResponse } from "next/server";
import { apiReportFormat, unknownApiReportFormat } from "@/app/api/reportFormat";
import { runQuantSignalBacktest } from "@/lib/quant/backtest";
import { MAX_QUANT_VIEW_TOP, parseQuantSignalFilters } from "@/lib/quant/view";
import { quantBacktestCsv } from "@/lib/reports/quantCsv";
import { quantBacktestMarkdown } from "@/lib/reports/markdown";
import { loadMarketState } from "@/lib/storage";

const DEFAULT_BACKTEST_TOP = 80;
const DEFAULT_HORIZON_HOURS = 1;
const DEFAULT_MAX_WINDOWS = 12;
const MAX_HORIZON_HOURS = 168;
const MAX_WINDOWS = 120;

function boundedIntegerParam(params: URLSearchParams, key: string, fallback: number, min: number, max: number): number {
  const raw = params.get(key);
  if (raw === null || raw.trim() === "") {
    return fallback;
  }

  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, Math.floor(parsed)));
}

export async function GET(request: NextRequest) {
  const requestedFormat = request.nextUrl.searchParams.get("format");
  const format = apiReportFormat(requestedFormat);
  if (!format) {
    return unknownApiReportFormat(requestedFormat);
  }
  const state = await loadMarketState(true);
  const filters = parseQuantSignalFilters(Object.fromEntries(request.nextUrl.searchParams.entries()));
  const top = boundedIntegerParam(request.nextUrl.searchParams, "top", DEFAULT_BACKTEST_TOP, 1, MAX_QUANT_VIEW_TOP);
  const horizonHours = boundedIntegerParam(request.nextUrl.searchParams, "horizonHours", DEFAULT_HORIZON_HOURS, 1, MAX_HORIZON_HOURS);
  const maxWindows = boundedIntegerParam(request.nextUrl.searchParams, "maxWindows", DEFAULT_MAX_WINDOWS, 2, MAX_WINDOWS);
  const report = runQuantSignalBacktest({
    state,
    top,
    horizonHours,
    maxWindows,
    category: filters.category,
    family: filters.family,
    label: filters.label,
  });
  const exportContext = {
    category: filters.category ?? null,
    family: filters.family ?? null,
    label: filters.label ?? null,
    ...(filters.preset ? { preset: filters.preset } : {}),
    top,
    horizonHours: report.horizonHours,
    maxWindows,
  };

  if (format === "csv") {
    return new NextResponse(quantBacktestCsv(report, exportContext), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": "attachment; filename=\"quant-backtest.csv\"",
      },
    });
  }

  if (format === "markdown") {
    return new NextResponse(quantBacktestMarkdown(report, exportContext), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": "attachment; filename=\"quant-backtest.md\"",
      },
    });
  }

  return NextResponse.json({
    ok: true,
    ...report,
    filters: exportContext,
    counts: {
      trades: report.trades.length,
      windows: report.windowCount,
      equityPoints: report.equityCurve.length,
      categories: Object.keys(report.byCategory).length,
      families: Object.keys(report.byFamily).length,
      labels: Object.keys(report.byLabel).length,
    },
  });
}
