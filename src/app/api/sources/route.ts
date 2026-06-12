import { NextRequest, NextResponse } from "next/server";
import { sourceHealthCsv } from "@/lib/reports/csv";
import { sourceHealthMarkdown } from "@/lib/reports/markdown";
import { validateSources } from "@/lib/sources";
import { loadMarketState } from "@/lib/storage";

function sourceFormat(value: string | null): "json" | "markdown" | "csv" {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "markdown" || normalized === "md") {
    return "markdown";
  }
  return normalized === "csv" ? "csv" : "json";
}

export async function GET(request: NextRequest) {
  const format = sourceFormat(request.nextUrl.searchParams.get("format"));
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
