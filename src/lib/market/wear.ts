import { clamp, round } from "@/lib/market/currencyUnits";
import type { WearBreakdown } from "@/lib/types";

export type WearInput = {
  capitalEx: number;
  tradeValueEx: number;
  steps: number;
  freshnessMinutes: number;
  sourceDisagreement: number;
  volatility: number;
  liquidityScore: number;
  riskMultiplier?: number;
};

const GOLD_TO_EX_RATE = 0.000007;
const BASE_GOLD_COST = 900;
const GOLD_PER_EX_TRADED = 115;
const STEP_GOLD_COST = 350;

export function calculateWear(input: WearInput): WearBreakdown {
  const capitalEx = Number.isFinite(input.capitalEx) ? Math.max(0, input.capitalEx) : 0;
  const tradeValueEx = Number.isFinite(input.tradeValueEx) ? Math.max(0, input.tradeValueEx) : 0;
  const steps = Number.isFinite(input.steps) ? Math.max(0, input.steps) : 0;
  const freshnessMinutes = Number.isFinite(input.freshnessMinutes) ? Math.max(0, input.freshnessMinutes) : 0;
  const riskMultiplier = Number.isFinite(input.riskMultiplier) ? Math.max(0, input.riskMultiplier!) : 0.45;
  const goldCost = Math.max(0, Math.round(BASE_GOLD_COST + capitalEx * GOLD_PER_EX_TRADED + steps * STEP_GOLD_COST));
  const staleBps = freshnessMinutes <= 60 ? 18 : 18 + Math.min(160, (freshnessMinutes - 60) * 2);
  const liquidityPenaltyBps = Math.round((100 - clamp(input.liquidityScore, 0, 100)) * 0.9);
  const slippageBps = 35 + liquidityPenaltyBps;
  const disagreementBps = Math.round(clamp(input.sourceDisagreement, 0, 0.5) * 10_000 * 0.35);
  const volatilityBps = Math.round(clamp(input.volatility, 0, 0.8) * 10_000 * riskMultiplier);
  const goldCostExEquivalent = goldCost * GOLD_TO_EX_RATE;
  const slippageWearEx = tradeValueEx * slippageBps / 10_000;
  const staleDataWearEx = tradeValueEx * staleBps / 10_000;
  const sourceDisagreementWearEx = tradeValueEx * disagreementBps / 10_000;
  const volatilityWearEx = tradeValueEx * volatilityBps / 10_000;
  const totalWearEx = goldCostExEquivalent + slippageWearEx + staleDataWearEx + sourceDisagreementWearEx + volatilityWearEx;

  return {
    goldCost,
    goldCostExEquivalent: round(goldCostExEquivalent),
    slippageWearEx: round(slippageWearEx),
    staleDataWearEx: round(staleDataWearEx),
    sourceDisagreementWearEx: round(sourceDisagreementWearEx),
    volatilityWearEx: round(volatilityWearEx),
    totalWearEx: round(totalWearEx),
  };
}
