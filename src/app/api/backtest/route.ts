import { NextResponse } from "next/server";
import { backtestMarkdown } from "@/lib/reports/markdown";
import { runBacktest } from "@/lib/simulation/backtest";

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

function backtestFormat(value: string | null): "json" | "markdown" {
  const normalized = value?.trim().toLowerCase();
  return normalized === "markdown" || normalized === "md" ? "markdown" : "json";
}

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

function markdownWithParameters(result: ReturnType<typeof runBacktest>, parameters: BacktestParameters): string {
  return [
    "# Backtest Parameters",
    `- from: ${result.from}`,
    `- to: ${result.to}`,
    `- league: ${result.league}`,
    `- capital: ${parameters.capitalEx} Ex`,
    `- scan top: ${parameters.scanTop}`,
    `- min ROI: ${(parameters.minRoi * 100).toFixed(2)}%`,
    `- min liquidity: ${parameters.minLiquidity}`,
    `- max trades per window: ${parameters.maxTradesPerWindow}`,
    `- max trades per type: ${parameters.maxTradesPerType}`,
    "",
    backtestMarkdown(result),
  ].join("\n");
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const parameters = backtestParameters(params);
  const result = runBacktest(parameters);

  if (backtestFormat(params.get("format")) === "markdown") {
    return new NextResponse(markdownWithParameters(result, parameters), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": "attachment; filename=\"backtest-summary.md\"",
      },
    });
  }

  return NextResponse.json({
    ...result,
    parameters: { ...parameters, from: result.from, to: result.to, league: result.league },
  });
}
