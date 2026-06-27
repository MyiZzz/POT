import { NextResponse } from "next/server";

export type ApiReportFormat = "json" | "markdown" | "csv";

export function apiReportFormat(value: string | null): ApiReportFormat | null {
  const normalized = value?.trim().toLowerCase();
  if (!normalized || normalized === "json") {
    return "json";
  }
  if (normalized === "markdown" || normalized === "md") {
    return "markdown";
  }
  if (normalized === "csv") {
    return "csv";
  }
  return null;
}

export function unknownApiReportFormat(value: string | null): NextResponse {
  return NextResponse.json({
    ok: false,
    error: "unknown_format",
    format: value ?? "",
    supportedFormats: ["json", "markdown", "md", "csv"],
  }, { status: 400 });
}

export function apiReportResponse(body: string, filename: string, status?: number): NextResponse {
  const contentType = filename.endsWith(".csv") ? "text/csv" : "text/markdown";
  return new NextResponse(body, {
    status,
    headers: {
      "content-type": `${contentType}; charset=utf-8`,
      "content-disposition": `attachment; filename="${filename}"`,
    },
  });
}
