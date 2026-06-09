import type { Strategy } from "@/lib/types";

function cell(value: unknown): string {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function strategiesCsv(strategies: Strategy[]): string {
  const header = [
    "id",
    "type",
    "title",
    "net_roi",
    "net_profit_ex",
    "volume_min_ex",
    "max_recommended_size_ex",
    "rounding_loss_ex",
    "prediction_score",
    "liquidity_score",
    "risk_level",
    "freshness_minutes",
  ];
  const rows = strategies.map((strategy) => [
    strategy.id,
    strategy.type,
    strategy.title,
    strategy.netRoi,
    strategy.netProfitEx,
    strategy.volumeMinEx,
    strategy.maxRecommendedSizeEx,
    strategy.roundingLossEx,
    strategy.predictionScore,
    strategy.liquidityScore,
    strategy.riskLevel,
    strategy.freshnessMinutes,
  ]);
  return [header, ...rows].map((row) => row.map(cell).join(",")).join("\n");
}
