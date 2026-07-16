import { NextRequest, NextResponse } from "next/server";
import { apiReportFormat, apiReportResponse, unknownApiReportFormat } from "@/app/api/reportFormat";
import { sourceHealthCsv } from "@/lib/reports/csv";
import { sourceHealthMarkdown } from "@/lib/reports/markdown";
import { validateSources } from "@/lib/sources";
import { loadMarketState } from "@/lib/storage";

export async function GET(request: NextRequest) {
  const requestedFormat = request.nextUrl.searchParams.get("format");
  const format = apiReportFormat(requestedFormat);
  if (!format) {
    return unknownApiReportFormat(requestedFormat);
  }
  const health = request.nextUrl.searchParams.get("live") === "1"
    ? await validateSources()
    : (await loadMarketState(true)).sourceHealth;
  if (format === "markdown") {
    return apiReportResponse(["# Source Health", "", sourceHealthMarkdown(health)].join("\n"), "source-health.md");
  }
  if (format === "csv") {
    return apiReportResponse(sourceHealthCsv(health), "source-health.csv");
  }
  return NextResponse.json(health);
}
