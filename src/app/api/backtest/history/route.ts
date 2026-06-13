import { NextResponse } from "next/server";
import { buildBacktestRunHistoryReport } from "@/lib/reports/backtestHistory";
import { backtestRunHistoryMarkdown } from "@/lib/reports/markdown";
import type { DatabaseTarget } from "@/lib/db";

function responseFormat(value: string | null): "json" | "markdown" {
  const normalized = value?.trim().toLowerCase();
  return normalized === "markdown" || normalized === "md" ? "markdown" : "json";
}

function boundedLimit(value: string | null): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return 20;
  }
  return Math.min(100, Math.max(1, Math.trunc(parsed)));
}

function databaseTarget(value: string | null): DatabaseTarget {
  return value === "local" ? "local" : "remote";
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const report = await buildBacktestRunHistoryReport(
    databaseTarget(params.get("target") ?? params.get("dbTarget")),
    boundedLimit(params.get("limit") ?? params.get("top")),
    params.get("runId")?.trim() || undefined,
  );

  if (responseFormat(params.get("format")) === "markdown") {
    return new NextResponse(backtestRunHistoryMarkdown(report), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": "attachment; filename=\"backtest-run-history.md\"",
      },
    });
  }

  return NextResponse.json(report);
}
