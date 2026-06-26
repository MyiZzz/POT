import type { QuantSignalBacktestReport, QuantSignalBacktestStats } from "@/lib/quant/backtest";
import type { QuantSignalReport } from "@/lib/quant/signals";

export type QuantSignalExportContext = {
  category?: string | null;
  family?: string | null;
  label?: string | null;
  preset?: string | null;
  top?: number | null;
};

export type QuantBacktestExportContext = QuantSignalExportContext & {
  horizonHours?: number | null;
  maxWindows?: number | null;
};

function cell(value: unknown): string {
  const text = typeof value === "string" && /^[=+\-@\t\r]/.test(value)
    ? `'${value}`
    : String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function quantSignalFilterCells(context: QuantSignalExportContext | undefined): unknown[] {
  return context ? [
    context.category ?? "",
    context.family ?? "",
    context.label ?? "",
    context.preset ?? "",
    context.top ?? "",
  ] : [];
}

function quantBacktestFilterCells(context: QuantBacktestExportContext | undefined): unknown[] {
  return context ? [
    context.category ?? "",
    context.family ?? "",
    context.label ?? "",
    context.preset ?? "",
    context.top ?? "",
    context.horizonHours ?? "",
    context.maxWindows ?? "",
  ] : [];
}

export function quantSignalCsv(report: QuantSignalReport, context?: QuantSignalExportContext): string {
  const signalHeader = [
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
  const filterHeader = context ? [
    "filter_category",
    "filter_family",
    "filter_label",
    "filter_preset",
    "filter_top",
  ] : [];
  const header = [...signalHeader, ...filterHeader];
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
    ...quantSignalFilterCells(context),
  ]);
  if (context && rows.length === 0) {
    rows.push([
      ...Array.from({ length: signalHeader.length }, () => ""),
      ...quantSignalFilterCells(context),
    ]);
  }
  return [header, ...rows].map((row) => row.map(cell).join(",")).join("\n");
}

export function quantBacktestCsv(report: QuantSignalBacktestReport, context?: QuantBacktestExportContext): string {
  const reportHeader = [
    "row_type",
    "section",
    "group",
    "count",
    "win_rate",
    "average_return",
    "median_return",
    "max_drawdown",
    "turnover",
    "liquidity_impact_proxy",
    "false_positive_rate_proxy",
    "signal_id",
    "asset_key",
    "asset_name",
    "category",
    "family",
    "label",
    "direction",
    "opened_at",
    "closed_at",
    "horizon_hours",
    "open_price_ex",
    "close_price_ex",
    "realized_return",
    "direction_adjusted_return",
    "score",
    "confidence",
    "outcome",
    "reason",
    "observed_horizon_min_hours",
    "observed_horizon_median_hours",
    "observed_horizon_max_hours",
    "observed_horizon_hours",
  ];
  const filterHeader = context ? [
    "filter_category",
    "filter_family",
    "filter_label",
    "filter_preset",
    "filter_top",
    "filter_horizon_hours",
    "filter_max_windows",
  ] : [];
  const header = [...reportHeader, ...filterHeader];
  const filterCells = quantBacktestFilterCells(context);
  const blankTradeColumns = Array.from({ length: 18 }, () => "");
  const blankObservedHorizonColumns = Array.from({ length: 4 }, () => "");
  const groupRowsFor = (section: string, entries: [string, QuantSignalBacktestStats][]) =>
    entries.map(([group, stats]) => [
      "group",
      section,
      group,
      stats.count,
      stats.winRate,
      stats.averageReturn,
      stats.medianReturn,
      "",
      "",
      stats.liquidityImpactProxy,
      stats.falsePositiveRateProxy,
      ...blankTradeColumns,
      ...blankObservedHorizonColumns,
      ...filterCells,
    ]);
  const summaryRow = [
    "summary",
    "overall",
    "all",
    report.signalsEvaluated,
    report.winRate,
    report.averageReturn,
    report.medianReturn,
    report.maxDrawdown,
    report.turnover,
    report.liquidityImpactProxy,
    report.falsePositiveRateProxy,
    ...blankTradeColumns,
    report.observedHorizonHours.min,
    report.observedHorizonHours.median,
    report.observedHorizonHours.max,
    "",
    ...filterCells,
  ];
  const groupRows = [
    ...groupRowsFor("by_family", Object.entries(report.byFamily)),
    ...groupRowsFor("by_label", Object.entries(report.byLabel)),
    ...groupRowsFor("by_category", Object.entries(report.byCategory)),
  ];
  const rows = report.trades.map((trade) => [
    "trade",
    "trades",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    trade.liquidityImpactProxy,
    "",
    trade.signalId,
    trade.assetKey,
    trade.assetName,
    trade.category,
    trade.family,
    trade.label,
    trade.direction,
    trade.openedAt,
    trade.closedAt,
    trade.horizonHours,
    trade.openPriceEx,
    trade.closePriceEx,
    trade.realizedReturn,
    trade.directionAdjustedReturn,
    trade.score,
    trade.confidence,
    trade.outcome,
    trade.reason,
    "",
    "",
    "",
    trade.observedHorizonHours,
    ...filterCells,
  ]);
  return [header, summaryRow, ...groupRows, ...rows].map((row) => row.map(cell).join(",")).join("\n");
}
