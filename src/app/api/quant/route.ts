import { NextRequest, NextResponse } from "next/server";
import { apiReportFormat, unknownApiReportFormat } from "@/app/api/reportFormat";
import { buildQuantSignalReport } from "@/lib/quant/signals";
import { filterQuantSignalReport, MAX_QUANT_VIEW_SOURCE_SIGNALS, parseQuantSignalFilters } from "@/lib/quant/view";
import { quantSignalCsv } from "@/lib/reports/quantCsv";
import { quantSignalMarkdown } from "@/lib/reports/markdown";
import { loadMarketState } from "@/lib/storage";

export async function GET(request: NextRequest) {
  const requestedFormat = request.nextUrl.searchParams.get("format");
  const format = apiReportFormat(requestedFormat);
  if (!format) {
    return unknownApiReportFormat(requestedFormat);
  }
  const state = await loadMarketState(true);
  const filters = parseQuantSignalFilters(Object.fromEntries(request.nextUrl.searchParams));
  const sourceReport = buildQuantSignalReport(state, { top: MAX_QUANT_VIEW_SOURCE_SIGNALS });
  const report = filterQuantSignalReport(sourceReport, filters);
  const exportContext = {
    category: filters.category ?? null,
    family: filters.family ?? null,
    label: filters.label ?? null,
    ...(filters.preset ? { preset: filters.preset } : {}),
    top: filters.top,
  };

  if (format === "csv") {
    return new NextResponse(quantSignalCsv(report, exportContext), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": "attachment; filename=\"quant-signals.csv\"",
      },
    });
  }

  if (format === "markdown") {
    return new NextResponse(quantSignalMarkdown(report, exportContext), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": "attachment; filename=\"quant-signals.md\"",
      },
    });
  }

  return NextResponse.json({
    ok: true,
    ...report,
    filters: exportContext,
    counts: {
      sourceSignals: sourceReport.signals.length,
      filteredSignals: report.signals.length,
      categories: new Set(report.signals.map((signal) => signal.category)).size,
      families: Object.keys(report.byFamily).length,
      labels: Object.keys(report.byLabel).length,
    },
  });
}
