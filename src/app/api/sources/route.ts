import { NextRequest, NextResponse } from "next/server";
import { sourceHealthMarkdown } from "@/lib/reports/markdown";
import { validateSources } from "@/lib/sources";
import { loadMarketState } from "@/lib/storage";

function sourceFormat(value: string | null): "json" | "markdown" {
  const normalized = value?.trim().toLowerCase();
  return normalized === "markdown" || normalized === "md" ? "markdown" : "json";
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
  return NextResponse.json(state.sourceHealth);
}
