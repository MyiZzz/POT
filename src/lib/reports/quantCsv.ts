import type { QuantSignalReport } from "@/lib/quant/signals";

function cell(value: unknown): string {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function quantSignalCsv(report: QuantSignalReport): string {
  const header = [
    "id",
    "asset_name",
    "category",
    "family",
    "label",
    "score",
    "confidence",
    "horizon",
    "reasons",
  ];
  const rows = report.signals.map((signal) => [
    signal.id,
    signal.assetName,
    signal.category,
    signal.family,
    signal.label,
    signal.score,
    signal.confidence,
    signal.horizon,
    signal.reasons.join(" | "),
  ]);
  return [header, ...rows].map((row) => row.map(cell).join(",")).join("\n");
}
