import { NextResponse } from "next/server";
import { backtestMarkdown } from "@/lib/reports/markdown";
import { runBacktest } from "@/lib/simulation/backtest";

function backtestFormat(value: string | null): "json" | "markdown" {
  const normalized = value?.trim().toLowerCase();
  return normalized === "markdown" || normalized === "md" ? "markdown" : "json";
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const result = runBacktest();

  if (backtestFormat(params.get("format")) === "markdown") {
    return new NextResponse(backtestMarkdown(result), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": "attachment; filename=\"backtest-summary.md\"",
      },
    });
  }

  return NextResponse.json(result);
}
