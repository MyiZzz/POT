import { NextResponse } from "next/server";
import { apiReportFormat, unknownApiReportFormat } from "@/app/api/reportFormat";
import { backtestReplayCsv } from "@/lib/reports/csv";
import { backtestReplayMarkdown } from "@/lib/reports/markdown";
import { backtestWindowError, runBacktest } from "@/lib/simulation/backtest";

type BacktestOptions = NonNullable<Parameters<typeof runBacktest>[0]>;
type BacktestQueryOptions = Omit<BacktestOptions, "states">;

type BacktestParameters = Required<
  Pick<
    BacktestQueryOptions,
    "capitalEx" | "scanTop" | "minRoi" | "minLiquidity" | "maxTradesPerWindow" | "maxTradesPerType"
  >
> &
  Pick<BacktestQueryOptions, "from" | "to" | "league">;

const DEFAULT_PARAMETERS: BacktestParameters = {
  capitalEx: 1000,
  scanTop: 50,
  minRoi: 0.02,
  minLiquidity: 10,
  maxTradesPerWindow: 5,
  maxTradesPerType: 1,
};

function firstQueryValue(params: URLSearchParams, keys: string[]): string | null {
  for (const key of keys) {
    const value = params.get(key);
    if (value?.trim()) {
      return value.trim();
    }
  }
  return null;
}

function clampNumber(value: number, min: number, max: number, integer = false): number {
  const bounded = Math.min(max, Math.max(min, value));
  return integer ? Math.trunc(bounded) : bounded;
}

function boundedNumber(
  params: URLSearchParams,
  keys: string[],
  fallback: number,
  min: number,
  max: number,
  integer = false,
): number {
  const raw = firstQueryValue(params, keys);
  if (raw === null) {
    return fallback;
  }

  const value = Number(raw);
  if (!Number.isFinite(value)) {
    return fallback;
  }

  return clampNumber(value, min, max, integer);
}

function boundedMinRoi(params: URLSearchParams): number {
  const decimal = firstQueryValue(params, ["minRoi"]);
  if (decimal !== null) {
    const value = Number(decimal);
    return Number.isFinite(value) ? clampNumber(value, 0, 1) : DEFAULT_PARAMETERS.minRoi;
  }

  const percent = firstQueryValue(params, ["minRoiPct"]);
  if (percent === null) {
    return DEFAULT_PARAMETERS.minRoi;
  }

  const value = Number(percent);
  return Number.isFinite(value) ? clampNumber(value / 100, 0, 1) : DEFAULT_PARAMETERS.minRoi;
}

function backtestParameters(params: URLSearchParams): BacktestParameters {
  return {
    from: firstQueryValue(params, ["from"]) ?? undefined,
    to: firstQueryValue(params, ["to"]) ?? undefined,
    league: firstQueryValue(params, ["league"]) ?? undefined,
    capitalEx: boundedNumber(params, ["capitalEx", "capital"], DEFAULT_PARAMETERS.capitalEx, 1, 1_000_000),
    scanTop: boundedNumber(params, ["scanTop", "top"], DEFAULT_PARAMETERS.scanTop, 1, 250, true),
    minRoi: boundedMinRoi(params),
    minLiquidity: boundedNumber(params, ["minLiquidity"], DEFAULT_PARAMETERS.minLiquidity, 0, 100),
    maxTradesPerWindow: boundedNumber(
      params,
      ["maxTradesPerWindow"],
      DEFAULT_PARAMETERS.maxTradesPerWindow,
      1,
      50,
      true,
    ),
    maxTradesPerType: boundedNumber(
      params,
      ["maxTradesPerType"],
      DEFAULT_PARAMETERS.maxTradesPerType,
      1,
      10,
      true,
    ),
  };
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const requestedFormat = params.get("format");
  const format = apiReportFormat(requestedFormat);
  if (!format) {
    return unknownApiReportFormat(requestedFormat);
  }
  const parameters = backtestParameters(params);
  const windowError = backtestWindowError(parameters);
  if (windowError) {
    return NextResponse.json({ ok: false, error: windowError }, { status: 400 });
  }
  const result = runBacktest(parameters);

  if (format === "markdown") {
    return new NextResponse(backtestReplayMarkdown(result, parameters), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": "attachment; filename=\"backtest-summary.md\"",
      },
    });
  }

  if (format === "csv") {
    return new NextResponse(backtestReplayCsv(result, parameters), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": "attachment; filename=\"backtest-summary.csv\"",
      },
    });
  }

  return NextResponse.json({
    ...result,
    parameters: { ...parameters, from: result.from, to: result.to, league: result.league },
  });
}
