import { NextRequest, NextResponse } from "next/server";
import { apiReportFormat, apiReportResponse, unknownApiReportFormat } from "@/app/api/reportFormat";
import { buildOnlineHourlyPlan, onlineHourlyPlanMarkdown, type OnlineAdvisorMode } from "@/lib/online/hourlyAdvisor";
import type { GoldRegime } from "@/lib/online/goldScheduler";
import { loadMarketState } from "@/lib/storage";

function parseNum(raw: string | null, fallback: number): number {
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export async function GET(request: NextRequest) {
  const requestedFormat = request.nextUrl.searchParams.get("format");
  const format = apiReportFormat(requestedFormat);
  if (!format) {
    return unknownApiReportFormat(requestedFormat);
  }

  const state = await loadMarketState(true);
  const sp = request.nextUrl.searchParams;
  const modeRaw = sp.get("mode");
  const mode: OnlineAdvisorMode = modeRaw === "guided" ? "guided" : "strict_tail_gate";
  const prevRegimeRaw = sp.get("regime");
  const prevRegime: GoldRegime =
    prevRegimeRaw === "abundant" || prevRegimeRaw === "tight" || prevRegimeRaw === "transition"
      ? prevRegimeRaw
      : "transition";

  const plan = buildOnlineHourlyPlan(state, {
    capitalEx: parseNum(sp.get("capitalEx"), 1000),
    goldBalance: parseNum(sp.get("goldBalance"), 150_000),
    lockedGold: parseNum(sp.get("lockedGold"), 0),
    reserveExitGold: parseNum(sp.get("reserveExitGold"), 25_000),
    bufferGold: parseNum(sp.get("bufferGold"), 15_000),
    hourlyGoldIncome: parseNum(sp.get("hourlyGoldIncome"), 50_000 / 24),
    prevRegime,
    mode,
    maxOrders: Math.min(12, Math.max(1, Math.floor(parseNum(sp.get("maxOrders"), 6)))),
  });

  if (format === "markdown") {
    return apiReportResponse(onlineHourlyPlanMarkdown(plan), "online-hourly-plan.md");
  }

  return NextResponse.json({
    ok: true,
    ...plan,
  });
}
