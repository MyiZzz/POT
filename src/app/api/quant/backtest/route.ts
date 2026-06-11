import { NextRequest, NextResponse } from "next/server";
import { runQuantSignalBacktest } from "@/lib/quant/backtest";
import { parseQuantSignalLabel } from "@/lib/quant/signals";
import { parseQuantReportFormat, parseQuantSignalFamily } from "@/lib/quant/view";
import { quantBacktestCsv } from "@/lib/reports/quantCsv";
import { quantBacktestMarkdown } from "@/lib/reports/markdown";
import { loadMarketState } from "@/lib/storage";

export async function GET(request: NextRequest) {
  const state = await loadMarketState(true);
  const top = Number(request.nextUrl.searchParams.get("top") ?? 80);
  const horizonHours = Number(request.nextUrl.searchParams.get("horizonHours") ?? 1);
  const maxWindows = Number(request.nextUrl.searchParams.get("maxWindows") ?? 12);
  const category = request.nextUrl.searchParams.get("category") ?? undefined;
  const family = parseQuantSignalFamily(request.nextUrl.searchParams.get("family"));
  const label = parseQuantSignalLabel(request.nextUrl.searchParams.get("label"));
  const format = parseQuantReportFormat(request.nextUrl.searchParams.get("format"));
  const report = runQuantSignalBacktest({
    state,
    top: Number.isFinite(top) ? top : 80,
    horizonHours: Number.isFinite(horizonHours) ? horizonHours : 1,
    maxWindows: Number.isFinite(maxWindows) ? maxWindows : 12,
    category,
    family,
    label,
  });

  if (format === "csv") {
    return new NextResponse(quantBacktestCsv(report), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": "attachment; filename=\"quant-backtest.csv\"",
      },
    });
  }

  if (format === "markdown") {
    return new NextResponse(quantBacktestMarkdown(report), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": "attachment; filename=\"quant-backtest.md\"",
      },
    });
  }

  return NextResponse.json(report);
}
