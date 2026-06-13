import { NextResponse } from "next/server";
import { buildBacktestRunDetailReport, buildBacktestRunHistoryReport } from "@/lib/reports/backtestHistory";
import { backtestRunDetailMarkdown, backtestRunHistoryMarkdown } from "@/lib/reports/markdown";
import type { BacktestRunTypeFilter, DatabaseTarget } from "@/lib/db";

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

function boundedTradeLimit(value: string | null): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return 500;
  }
  return Math.min(1000, Math.max(1, Math.trunc(parsed)));
}

function databaseTarget(value: string | null): DatabaseTarget {
  return value === "local" ? "local" : "remote";
}

function includeTrades(value: string | null): boolean {
  const normalized = value?.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
}

function runTypeFilter(value: string | null): BacktestRunTypeFilter | undefined {
  const normalized = value?.trim().toLowerCase();
  return normalized === "backtest" || normalized === "quant-backtest" ? normalized : undefined;
}

function detailFilter(value: string | null): string | undefined {
  return value?.trim() || undefined;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const target = databaseTarget(params.get("target") ?? params.get("dbTarget"));
  const format = responseFormat(params.get("format"));
  const runId = params.get("runId")?.trim() || undefined;
  const runType = runTypeFilter(params.get("runType") ?? params.get("type"));
  if (includeTrades(params.get("includeTrades")) || includeTrades(params.get("detail"))) {
    const report = await buildBacktestRunDetailReport(
      target,
      runId,
      boundedTradeLimit(params.get("tradeLimit") ?? params.get("maxTrades")),
      {
        family: detailFilter(params.get("family")),
        label: detailFilter(params.get("label")),
        category: detailFilter(params.get("category")),
      },
    );
    if (format === "markdown") {
      return new NextResponse(backtestRunDetailMarkdown(report), {
        headers: {
          "content-type": "text/markdown; charset=utf-8",
          "content-disposition": "attachment; filename=\"backtest-run-detail.md\"",
        },
      });
    }
    return NextResponse.json(report);
  }

  const report = await buildBacktestRunHistoryReport(
    target,
    boundedLimit(params.get("limit") ?? params.get("top")),
    runId,
    runType,
  );

  if (format === "markdown") {
    return new NextResponse(backtestRunHistoryMarkdown(report), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": "attachment; filename=\"backtest-run-history.md\"",
      },
    });
  }

  return NextResponse.json(report);
}
