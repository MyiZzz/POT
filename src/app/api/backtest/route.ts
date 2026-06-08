import { NextResponse } from "next/server";
import { runBacktest } from "@/lib/simulation/backtest";

export async function GET() {
  return NextResponse.json(runBacktest());
}
