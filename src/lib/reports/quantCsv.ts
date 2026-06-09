import type { QuantSignalBacktestReport } from "@/lib/quant/backtest";
import type { QuantSignalReport } from "@/lib/quant/signals";

function cell(value: unknown): string {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function quantSignalCsv(report: QuantSignalReport): string {
  const header = [
    "id",
    "asset_key",
    "asset_name",
    "category",
    "family",
    "label",
    "score",
    "confidence",
    "horizon",
    "generated_at",
    "metrics",
    "reasons",
  ];
  const rows = report.signals.map((signal) => [
    signal.id,
    signal.assetKey,
    signal.assetName,
    signal.category,
    signal.family,
    signal.label,
    signal.score,
    signal.confidence,
    signal.horizon,
    signal.generatedAt,
    JSON.stringify(signal.metrics),
    signal.reasons.join(" | "),
  ]);
  return [header, ...rows].map((row) => row.map(cell).join(",")).join("\n");
}

export function quantBacktestCsv(report: QuantSignalBacktestReport): string {
  const header = [
    "signal_id",
    "asset_name",
    "category",
    "family",
    "label",
    "opened_at",
    "closed_at",
    "realized_return",
    "direction_adjusted_return",
    "outcome",
    "liquidity_impact_proxy",
    "reason",
  ];
  const rows = report.trades.map((trade) => [
    trade.signalId,
    trade.assetName,
    trade.category,
    trade.family,
    trade.label,
    trade.openedAt,
    trade.closedAt,
    trade.realizedReturn,
    trade.directionAdjustedReturn,
    trade.outcome,
    trade.liquidityImpactProxy,
    trade.reason,
  ]);
  return [header, ...rows].map((row) => row.map(cell).join(",")).join("\n");
}
