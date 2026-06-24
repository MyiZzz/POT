import { NextRequest, NextResponse } from "next/server";
import { getIngestionStatus } from "@/lib/ingestion/status";
import { ingestionStatusCsv } from "@/lib/reports/csv";
import { ingestionStatusMarkdown } from "@/lib/reports/markdown";

export const dynamic = "force-dynamic";

function ingestionFormat(value: string | null): "json" | "markdown" | "csv" {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "markdown" || normalized === "md") {
    return "markdown";
  }
  return normalized === "csv" ? "csv" : "json";
}

export async function GET(request: NextRequest) {
  const status = await getIngestionStatus();
  const format = ingestionFormat(request.nextUrl.searchParams.get("format"));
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
