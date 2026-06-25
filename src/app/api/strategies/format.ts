import { NextResponse } from "next/server";

export type StrategyApiFormat = "json" | "markdown" | "csv";

export function strategyApiFormat(value: string | null): StrategyApiFormat | null {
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

export function unknownStrategyApiFormat(value: string | null): NextResponse {
  return NextResponse.json({
    ok: false,
    error: "unknown_format",
    format: value ?? "",
    supportedFormats: ["json", "markdown", "md", "csv"],
  }, { status: 400 });
}
