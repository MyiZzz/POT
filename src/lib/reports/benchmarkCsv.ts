import type { StrategyBenchmarkReport } from "@/lib/strategies/benchmarks";

function cell(value: unknown): string {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function strategyBenchmarkCsv(report: StrategyBenchmarkReport): string {
  const header = [
    "type",
    "label",
    "candidate_count",
    "net_roi_min",
    "net_roi_median",
    "net_roi_max",
    "average_net_roi",
    "average_total_wear_ex",
    "average_fill_probability",
    "average_liquidity_score",
    "false_positive_proxy",
    "recommendation",
    "reason",
  ];
  const rows = report.families.map((family) => [
    family.type,
    family.label,
    family.candidateCount,
    family.netRoiMin,
    family.netRoiMedian,
    family.netRoiMax,
    family.averageNetRoi,
    family.averageTotalWearEx,
    family.averageFillProbability,
    family.averageLiquidityScore,
    family.falsePositiveProxy,
    family.recommendation,
    family.reason,
  ]);
  return [header, ...rows].map((row) => row.map(cell).join(",")).join("\n");
}
