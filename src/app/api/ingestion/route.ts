import { NextRequest, NextResponse } from "next/server";
import { getIngestionStatus } from "@/lib/ingestion/status";
import { ingestionStatusMarkdown } from "@/lib/reports/markdown";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const status = await getIngestionStatus();
  if (request.nextUrl.searchParams.get("format") === "markdown") {
    return new NextResponse(ingestionStatusMarkdown(status), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": "attachment; filename=\"ingestion-status.md\"",
      },
    });
  }
  return NextResponse.json(status);
}
