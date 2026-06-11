import { NextRequest, NextResponse } from "next/server";
import { buildQuantSignalReport } from "@/lib/quant/signals";
import { filterQuantSignalReport, MAX_QUANT_VIEW_SOURCE_SIGNALS, parseQuantReportFormat, parseQuantSignalFilters } from "@/lib/quant/view";
import { quantSignalCsv } from "@/lib/reports/quantCsv";
import { quantSignalMarkdown } from "@/lib/reports/markdown";
import { loadMarketState } from "@/lib/storage";

export async function GET(request: NextRequest) {
  const state = await loadMarketState(true);
  const filters = parseQuantSignalFilters(Object.fromEntries(request.nextUrl.searchParams));
  const format = parseQuantReportFormat(request.nextUrl.searchParams.get("format"));
  const sourceReport = buildQuantSignalReport(state, { top: MAX_QUANT_VIEW_SOURCE_SIGNALS });
  const report = filterQuantSignalReport(sourceReport, filters);

  if (format === "csv") {
    return new NextResponse(quantSignalCsv(report), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": "attachment; filename=\"quant-signals.csv\"",
      },
    });
  }

  if (format === "markdown") {
    return new NextResponse(quantSignalMarkdown(report), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": "attachment; filename=\"quant-signals.md\"",
      },
    });
  }

  return NextResponse.json(report);
}
