import { clamp, round } from "@/lib/market/currencyUnits";

export type PredictionInput = {
  netRoi: number;
  liquidityScore: number;
  sourceDisagreement: number;
  freshnessMinutes: number;
  momentum: number;
  volatility: number;
  spreadPersistence: number;
};

export type PredictionResult = {
  predictionScore: number;
  fillProbabilityEstimate: number;
  expectedNetRoiNext1h: number;
  riskReasons: string[];
  explanation: string[];
};

export function scorePrediction(input: PredictionInput): PredictionResult {
  const freshnessScore = clamp(1 - input.freshnessMinutes / 180, 0, 1);
  const sourceAgreementScore = clamp(1 - input.sourceDisagreement / 0.25, 0, 1);
  const momentumScore = clamp(0.5 + input.momentum * 2, 0, 1);
  const volatilityScore = clamp(1 - input.volatility / 0.22, 0, 1);
  const roiScore = clamp(input.netRoi / 0.25, 0, 1);
  const liquidityScore = clamp(input.liquidityScore / 100, 0, 1);
  const weighted =
    roiScore * 0.2 +
    liquidityScore * 0.22 +
    sourceAgreementScore * 0.16 +
    momentumScore * 0.12 +
    volatilityScore * 0.12 +
    freshnessScore * 0.1 +
    input.spreadPersistence * 0.08;

  const riskReasons: string[] = [];
  if (input.sourceDisagreement > 0.12) {
    riskReasons.push("Source or endpoint price disagreement is elevated.");
  }
  if (input.freshnessMinutes > 90) {
    riskReasons.push("Market data is older than 90 minutes.");
  }
  if (input.volatility > 0.12) {
    riskReasons.push("Recent price volatility increases fill risk.");
  }
  if (input.liquidityScore < 45) {
    riskReasons.push("Observed liquidity is thin for this route.");
  }
  if (riskReasons.length === 0) {
    riskReasons.push("Main risks are ordinary spread decay and manual fill uncertainty.");
  }

  const predictionScore = Math.round(weighted * 100);
  const fillProbabilityEstimate = round(clamp(0.18 + weighted * 0.68 - input.volatility * 0.3, 0.05, 0.9), 3);
  const expectedNetRoiNext1h = round(input.netRoi * (0.72 + input.spreadPersistence * 0.18) - input.volatility * 0.35, 4);

  return {
    predictionScore,
    fillProbabilityEstimate,
    expectedNetRoiNext1h,
    riskReasons,
    explanation: [
      `Liquidity contributes ${Math.round(liquidityScore * 100)}/100.`,
      `Source agreement contributes ${Math.round(sourceAgreementScore * 100)}/100.`,
      `Momentum is ${(input.momentum * 100).toFixed(1)}% with volatility ${(input.volatility * 100).toFixed(1)}%.`,
      `Freshness score is ${Math.round(freshnessScore * 100)}/100.`,
    ],
  };
}
