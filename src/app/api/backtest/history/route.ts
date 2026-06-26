import { NextResponse } from "next/server";
import { apiReportFormat, unknownApiReportFormat } from "@/app/api/reportFormat";
import { buildBacktestRunDetailReport, buildBacktestRunHistoryReport } from "@/lib/reports/backtestHistory";
import { backtestRunDetailCsv, backtestRunHistoryCsv } from "@/lib/reports/csv";
import { backtestRunDetailMarkdown, backtestRunHistoryMarkdown } from "@/lib/reports/markdown";
import type { BacktestRunTypeFilter, DatabaseTarget } from "@/lib/db";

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

function databaseTarget(value: string | null): DatabaseTarget | null {
  const normalized = value?.trim().toLowerCase();
  if (!normalized || normalized === "remote") {
    return "remote";
  }
  return normalized === "local" ? "local" : null;
}

function includeTrades(value: string | null): boolean {
  const normalized = value?.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
}

function runTypeFilter(value: string | null): BacktestRunTypeFilter | undefined | null {
  const normalized = value?.trim().toLowerCase();
  if (!normalized) {
    return undefined;
  }
  return normalized === "backtest" || normalized === "quant-backtest" ? normalized : null;
}

function detailFilter(value: string | null): string | undefined {
  return value?.trim() || undefined;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const requestedFormat = params.get("format");
  const format = apiReportFormat(requestedFormat);
  if (!format) {
    return unknownApiReportFormat(requestedFormat);
  }
  const requestedTarget = params.get("target") ?? params.get("dbTarget");
  const target = databaseTarget(requestedTarget);
  if (!target) {
    return NextResponse.json({
      ok: false,
      error: "unknown_database_target",
      target: requestedTarget,
      supportedTargets: ["remote", "local"],
    }, { status: 400 });
  }
  const runId = params.get("runId")?.trim() || undefined;
  if (includeTrades(params.get("includeTrades")) || includeTrades(params.get("detail"))) {
    const report = await buildBacktestRunDetailReport(
      target,
      runId,
      boundedTradeLimit(params.get("tradeLimit") ?? params.get("maxTrades")),
      {
        family: detailFilter(params.get("family")),
        label: detailFilter(params.get("label")),
        preset: detailFilter(params.get("preset")),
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
    if (format === "csv") {
      return new NextResponse(backtestRunDetailCsv(report), {
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": "attachment; filename=\"backtest-run-detail.csv\"",
        },
      });
    }
    return NextResponse.json(report);
  }

  const requestedRunType = params.get("runType") ?? params.get("type");
  const runType = runTypeFilter(requestedRunType);
  if (runType === null) {
    return NextResponse.json({
      ok: false,
      error: "unknown_backtest_run_type",
      runType: requestedRunType,
      supportedRunTypes: ["backtest", "quant-backtest"],
    }, { status: 400 });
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
  if (format === "csv") {
    return new NextResponse(backtestRunHistoryCsv(report), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": "attachment; filename=\"backtest-run-history.csv\"",
      },
    });
  }

  return NextResponse.json(report);
}
