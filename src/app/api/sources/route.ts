import { NextRequest, NextResponse } from "next/server";
import { apiReportFormat, unknownApiReportFormat } from "@/app/api/reportFormat";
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
  if (request.nextUrl.searchParams.get("live") === "1") {
    const health = await validateSources();
    if (format === "markdown") {
      return new NextResponse(["# Source Health", "", sourceHealthMarkdown(health)].join("\n"), {
        headers: {
          "content-type": "text/markdown; charset=utf-8",
          "content-disposition": "attachment; filename=\"source-health.md\"",
        },
      });
    }
    if (format === "csv") {
      return new NextResponse(sourceHealthCsv(health), {
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": "attachment; filename=\"source-health.csv\"",
        },
      });
    }
    return NextResponse.json(health);
  }
  const state = await loadMarketState(true);
  if (format === "markdown") {
    return new NextResponse(["# Source Health", "", sourceHealthMarkdown(state.sourceHealth)].join("\n"), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": "attachment; filename=\"source-health.md\"",
      },
    });
  }
  if (format === "csv") {
    return new NextResponse(sourceHealthCsv(state.sourceHealth), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": "attachment; filename=\"source-health.csv\"",
      },
    });
  }
  return NextResponse.json(state.sourceHealth);
}
