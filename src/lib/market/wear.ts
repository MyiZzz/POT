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
  const goldCost = Math.max(0, Math.round(BASE_GOLD_COST + input.capitalEx * GOLD_PER_EX_TRADED + input.steps * STEP_GOLD_COST));
  const staleBps = input.freshnessMinutes <= 60 ? 18 : 18 + Math.min(160, (input.freshnessMinutes - 60) * 2);
  const liquidityPenaltyBps = Math.round((100 - clamp(input.liquidityScore, 0, 100)) * 0.9);
  const slippageBps = 35 + liquidityPenaltyBps;
  const disagreementBps = Math.round(clamp(input.sourceDisagreement, 0, 0.5) * 10_000 * 0.35);
  const volatilityBps = Math.round(clamp(input.volatility, 0, 0.8) * 10_000 * (input.riskMultiplier ?? 0.45));
  const goldCostExEquivalent = goldCost * GOLD_TO_EX_RATE;
  const slippageWearEx = input.tradeValueEx * slippageBps / 10_000;
  const staleDataWearEx = input.tradeValueEx * staleBps / 10_000;
  const sourceDisagreementWearEx = input.tradeValueEx * disagreementBps / 10_000;
  const volatilityWearEx = input.tradeValueEx * volatilityBps / 10_000;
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
