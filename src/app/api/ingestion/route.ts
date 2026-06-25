import { NextRequest, NextResponse } from "next/server";
import { apiReportFormat, unknownApiReportFormat } from "@/app/api/reportFormat";
import { getIngestionStatus } from "@/lib/ingestion/status";
import { ingestionStatusCsv } from "@/lib/reports/csv";
import { ingestionStatusMarkdown } from "@/lib/reports/markdown";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const requestedFormat = request.nextUrl.searchParams.get("format");
  const format = apiReportFormat(requestedFormat);
  if (!format) {
    return unknownApiReportFormat(requestedFormat);
  }
  const status = await getIngestionStatus();
  if (format === "csv") {
    return new NextResponse(ingestionStatusCsv(status), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": "attachment; filename=\"ingestion-status.csv\"",
      },
    });
  }
  if (format === "markdown") {
    return new NextResponse(ingestionStatusMarkdown(status), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": "attachment; filename=\"ingestion-status.md\"",
      },
    });
  }
  return NextResponse.json(status);
}
