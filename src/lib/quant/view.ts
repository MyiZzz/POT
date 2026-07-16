import {
  QUANT_SIGNAL_FAMILIES,
  QUANT_SIGNAL_LABELS,
  parseQuantSignalLabel,
  type QuantSignal,
  type QuantSignalFamily,
  type QuantSignalLabel,
  type QuantSignalReport,
} from "@/lib/quant/signals";
import type { QuantSignalBacktestReport, QuantSignalBacktestTrade } from "@/lib/quant/backtest";

export const DEFAULT_QUANT_VIEW_TOP = 120;
export const MAX_QUANT_VIEW_TOP = 300;
export const MAX_QUANT_VIEW_SOURCE_SIGNALS = 840;
export const DEFAULT_QUANT_PAGE_BACKTEST_TOP = 20;
export const DEFAULT_QUANT_PAGE_BACKTEST_MAX_WINDOWS = 4;
export const DEFAULT_QUANT_PAGE_BACKTEST_HORIZON_HOURS = 1;

export type QuantSignalFilterPresetId =
  | "cross-source-persistence"
  | "volatility-compression"
  | "season-demand";

export type QuantSignalFilterPreset = {
  id: QuantSignalFilterPresetId;
  title: string;
  family: QuantSignalFamily;
  label: QuantSignalLabel;
  description: string;
};

export type QuantSignalFilterState = {
  category?: string;
  family?: QuantSignalFamily;
  label?: QuantSignalLabel;
  preset?: QuantSignalFilterPresetId;
  top: number;
};

export type QuantSignalMetricHighlight = {
  label: string;
  value: string;
};

export type QuantSignalDrilldown = {
  signal: QuantSignal;
  metrics: QuantSignalMetricHighlight[];
};

export type QuantSignalDrilldownGroup = {
  family: QuantSignalFamily;
  title: string;
  rows: QuantSignalDrilldown[];
};

type QuantBacktestDrilldownStats = {
  count: number;
  winRate: number;
  averageReturn: number;
  medianReturn: number;
  falsePositiveRateProxy: number;
  liquidityImpactProxy: number;
};

export type QuantBacktestFamilyLabelDrilldown = QuantBacktestDrilldownStats & {
  family: QuantSignalFamily;
  label: QuantSignalLabel;
};

export type QuantBacktestPresetCategoryDrilldown = QuantBacktestDrilldownStats & {
  preset: QuantSignalFilterPreset;
  category: string;
};

const DRILLDOWN_FAMILIES: QuantSignalFamily[] = [
  "trend_momentum",
  "relative_strength",
  "mean_reversion",
  "volume_expansion",
  "volatility_breakout",
  "season_phase",
  "cross_source_disagreement",
];

const DRILLDOWN_TITLES: Record<QuantSignalFamily, string> = {
  trend_momentum: "Trend / momentum",
  mean_reversion: "Mean reversion",
  volume_expansion: "Volume expansion",
  relative_strength: "Relative strength",
  volatility_breakout: "Volatility compression",
  season_phase: "Season phase",
  cross_source_disagreement: "Cross-source persistence",
};

export const QUANT_SIGNAL_FILTER_PRESETS: QuantSignalFilterPreset[] = [
  {
    id: "cross-source-persistence",
    title: "Cross-source persistence",
    family: "cross_source_disagreement",
    label: "Watch",
    description: "Persistent source divergence that still needs liquidity confirmation.",
  },
  {
    id: "volatility-compression",
    title: "Compression watch",
    family: "volatility_breakout",
    label: "Watch",
    description: "Compression or breakout candidates before they graduate into ranking.",
  },
  {
    id: "season-demand",
    title: "Season demand",
    family: "season_phase",
    label: "Accumulate Candidate",
    description: "Season-sensitive assets with positive purchasing-power bias.",
  },
];

export function firstSearchParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function boundedTop(value: string | string[] | undefined, fallback = DEFAULT_QUANT_VIEW_TOP): number {
  const parsed = Number(firstSearchParam(value) ?? fallback);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.max(1, Math.min(MAX_QUANT_VIEW_TOP, Math.floor(parsed)));
}

export function parseQuantSignalFamily(value: string | null | undefined): QuantSignalFamily | undefined {
  const normalized = value?.trim();
  if (!normalized) {
    return undefined;
  }
  const exact = QUANT_SIGNAL_FAMILIES.find((family) => family === normalized);
  if (exact) {
    return exact;
  }
  const underscored = normalized.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return QUANT_SIGNAL_FAMILIES.find((family) => family === underscored);
}

export function parseQuantSignalFilterPreset(value: string | null | undefined): QuantSignalFilterPreset | undefined {
  const normalized = value?.trim();
  if (!normalized) {
    return undefined;
  }
  const slug = normalized.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return QUANT_SIGNAL_FILTER_PRESETS.find((preset) => preset.id === slug);
}

export function parseQuantSignalFilters(params: Record<string, string | string[] | undefined>): QuantSignalFilterState {
  const category = firstSearchParam(params.category)?.trim();
  const preset = parseQuantSignalFilterPreset(firstSearchParam(params.preset));
  return {
    category: category || undefined,
    family: parseQuantSignalFamily(firstSearchParam(params.family)) ?? preset?.family,
    label: parseQuantSignalLabel(firstSearchParam(params.label)) ?? preset?.label,
    ...(preset ? { preset: preset.id } : {}),
    top: boundedTop(params.top),
  };
}

function countsBy<T extends string>(values: T[], all: readonly T[]): Record<T, number> {
  return Object.fromEntries(all.map((key) => [key, values.filter((value) => value === key).length])) as Record<T, number>;
}

function median(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function backtestDrilldownStats(trades: QuantSignalBacktestTrade[]): QuantBacktestDrilldownStats | null {
  if (trades.length === 0) {
    return null;
  }
  const returns = trades.map((trade) => trade.directionAdjustedReturn);
  return {
    count: trades.length,
    winRate: trades.filter((trade) => trade.outcome === "win").length / trades.length,
    averageReturn: returns.reduce((sum, value) => sum + value, 0) / trades.length,
    medianReturn: median(returns),
    falsePositiveRateProxy: trades.filter((trade) => trade.outcome === "loss").length / trades.length,
    liquidityImpactProxy: trades.reduce((sum, trade) => sum + trade.liquidityImpactProxy, 0) / trades.length,
  };
}

function familyLabelDrilldownStats(
  family: QuantSignalFamily,
  label: QuantSignalLabel,
  trades: QuantSignalBacktestTrade[],
): QuantBacktestFamilyLabelDrilldown | null {
  const stats = backtestDrilldownStats(trades);
  return stats ? { family, label, ...stats } : null;
}

function presetCategoryDrilldownStats(
  preset: QuantSignalFilterPreset,
  category: string,
  trades: QuantSignalBacktestTrade[],
): QuantBacktestPresetCategoryDrilldown | null {
  const stats = backtestDrilldownStats(trades);
  return stats ? { preset, category, ...stats } : null;
}

function metricText(value: QuantSignal["metrics"][string] | undefined): string {
  if (typeof value === "number") {
    return Number.isInteger(value) ? String(value) : value.toFixed(3).replace(/0+$/g, "").replace(/\.$/, "");
  }
  if (typeof value === "string" && value.length) {
    return value;
  }
  return "-";
}

function metricPercent(value: QuantSignal["metrics"][string] | undefined): string {
  return typeof value === "number" ? `${(value * 100).toFixed(1)}%` : "-";
}

function metricHours(value: QuantSignal["metrics"][string] | undefined): string {
  return typeof value === "number" ? `${value.toFixed(value >= 10 ? 0 : 1)}h` : "-";
}

function metricFlag(value: QuantSignal["metrics"][string] | undefined): string {
  if (value === 1) {
    return "yes";
  }
  if (value === 0) {
    return "no";
  }
  return "-";
}

export function quantSignalMetricHighlights(signal: QuantSignal): QuantSignalMetricHighlight[] {
  switch (signal.family) {
    case "trend_momentum":
      return [
        { label: "24h", value: metricPercent(signal.metrics.nHourMomentum) },
        { label: "7d", value: metricPercent(signal.metrics.nDayMomentum) },
        { label: "ma slope", value: metricPercent(signal.metrics.shortAverageSlope) },
        { label: "breakout", value: metricFlag(signal.metrics.breakoutAboveRecentHigh) },
        { label: "higher run", value: metricText(signal.metrics.higherCloseRun) },
      ];
    case "relative_strength":
      return [
        { label: "vs divine", value: metricPercent(signal.metrics.relativeStrengthVsDivine) },
        { label: "vs chaos", value: metricPercent(signal.metrics.relativeStrengthVsChaos) },
        { label: "vs exalted", value: metricPercent(signal.metrics.relativeStrengthVsExalted) },
        { label: "benchmark", value: metricText(signal.metrics.benchmarkAsset) },
        { label: "power", value: metricPercent(signal.metrics.purchasingPowerRelativeStrength) },
      ];
    case "mean_reversion":
      return [
        { label: "z-score", value: metricText(signal.metrics.zScore) },
        { label: "percentile", value: metricPercent(signal.metrics.historicalPercentile) },
        { label: "distance", value: metricPercent(signal.metrics.distanceFromMovingAverage) },
        { label: "low price", value: metricFlag(signal.metrics.lowPriceSignal) },
        { label: "liquidity", value: metricFlag(signal.metrics.liquidityAcceptable) },
      ];
    case "volume_expansion":
      return [
        { label: "expansion", value: metricPercent(signal.metrics.volumeExpansion) },
        { label: "rel vol", value: metricText(signal.metrics.relativeVolume) },
        { label: "price+vol", value: metricFlag(signal.metrics.priceIncreaseWithVolumeExpansion) },
        { label: "stable spike", value: metricFlag(signal.metrics.stablePriceVolumeSpike) },
        { label: "noise", value: metricFlag(signal.metrics.lowVolumeNoise) },
      ];
    case "volatility_breakout":
      return [
        { label: "compression", value: metricText(signal.metrics.compressionRun) },
        { label: "hours", value: metricHours(signal.metrics.compressionWindowHours) },
        { label: "range", value: metricPercent(signal.metrics.rangeCompression) },
        { label: "direction", value: metricText(signal.metrics.breakoutDirection) },
        { label: "vol risk", value: metricPercent(signal.metrics.highVolatilityRisk) },
      ];
    case "season_phase":
      return [
        { label: "phase", value: metricText(signal.metrics.seasonPhase) },
        { label: "driver", value: metricText(signal.metrics.demandDriver) },
        { label: "power", value: metricPercent(signal.metrics.purchasingPowerMomentum) },
        { label: "benchmark", value: metricText(signal.metrics.baseCurrencyBenchmark) },
        { label: "bias", value: metricPercent(signal.metrics.phaseBias) },
      ];
    case "cross_source_disagreement":
      return [
        { label: "current", value: metricPercent(signal.metrics.disagreement) },
        { label: "trend", value: metricText(signal.metrics.divergenceTrend) },
        { label: "class", value: metricText(signal.metrics.sourceDisagreementClassification) },
        { label: "liquidity", value: metricFlag(signal.metrics.liquidityAcceptable) },
        { label: "history", value: metricHours(signal.metrics.maxHistoryHours) },
      ];
    default:
      return [];
  }
}

export function quantSignalDrilldownGroups(signals: QuantSignal[], perFamily = 4): QuantSignalDrilldownGroup[] {
  const limit = Math.max(1, Math.floor(perFamily));
  return DRILLDOWN_FAMILIES.map((family) => {
    const rows = signals
      .filter((signal) => signal.family === family)
      .slice(0, limit)
      .map((signal) => ({
        signal,
        metrics: quantSignalMetricHighlights(signal),
      }));
    return {
      family,
      title: DRILLDOWN_TITLES[family],
      rows,
    };
  }).filter((group) => group.rows.length > 0);
}

export function quantBacktestFamilyLabelDrilldowns(
  report: QuantSignalBacktestReport,
  limit = 12,
): QuantBacktestFamilyLabelDrilldown[] {
  const rows = QUANT_SIGNAL_FAMILIES.flatMap((family) => (
    QUANT_SIGNAL_LABELS.map((label) => familyLabelDrilldownStats(
      family,
      label,
      report.trades.filter((trade) => trade.family === family && trade.label === label),
    ))
  ))
    .filter((row): row is QuantBacktestFamilyLabelDrilldown => row !== null)
    .sort((a, b) => (
      b.count - a.count ||
      b.falsePositiveRateProxy - a.falsePositiveRateProxy ||
      b.averageReturn - a.averageReturn ||
      a.family.localeCompare(b.family) ||
      a.label.localeCompare(b.label)
    ));

  return rows.slice(0, Math.max(1, Math.floor(limit)));
}

export function quantBacktestPresetCategoryDrilldowns(
  presetReports: { preset: QuantSignalFilterPreset; report: QuantSignalBacktestReport }[],
  limit = 12,
): QuantBacktestPresetCategoryDrilldown[] {
  const rows = presetReports.flatMap(({ preset, report }) => {
    const categories = [...new Set(report.trades.map((trade) => trade.category))].sort();
    return categories.map((category) => presetCategoryDrilldownStats(
      preset,
      category,
      report.trades.filter((trade) => trade.category === category),
    ));
  })
    .filter((row): row is QuantBacktestPresetCategoryDrilldown => row !== null)
    .sort((a, b) => (
      b.count - a.count ||
      b.falsePositiveRateProxy - a.falsePositiveRateProxy ||
      b.averageReturn - a.averageReturn ||
      a.preset.title.localeCompare(b.preset.title) ||
      a.category.localeCompare(b.category)
    ));

  return rows.slice(0, Math.max(1, Math.floor(limit)));
}

export function filterQuantSignalReport(report: QuantSignalReport, filters: QuantSignalFilterState): QuantSignalReport {
  const signals = report.signals
    .filter((signal) => (filters.category ? signal.category === filters.category : true))
    .filter((signal) => (filters.family ? signal.family === filters.family : true))
    .filter((signal) => (filters.label ? signal.label === filters.label : true))
    .slice(0, filters.top);

  return {
    ...report,
    signals,
    byLabel: countsBy(signals.map((signal) => signal.label), QUANT_SIGNAL_LABELS),
    byFamily: countsBy(signals.map((signal) => signal.family), QUANT_SIGNAL_FAMILIES),
  };
}

export function quantSignalLabelParam(label: QuantSignalLabel): string {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

export function quantSignalHref(
  path: string,
  values: Record<string, string | number | undefined>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined) {
      params.set(key, String(value));
    }
  }
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

export function quantSignalFilterSummary(filters: QuantSignalFilterState): string {
  const preset = filters.preset
    ? QUANT_SIGNAL_FILTER_PRESETS.find((candidate) => candidate.id === filters.preset)
    : undefined;
  if (preset) {
    const parts = [preset.title, filters.category].filter(Boolean);
    return parts.join(" / ");
  }
  const parts = [
    filters.label,
    filters.family,
    filters.category,
  ].filter(Boolean);
  return parts.length ? parts.join(" / ") : "All quant signals";
}

export function quantSignalCategoryCounts(signals: QuantSignal[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const signal of signals) {
    counts.set(signal.category, (counts.get(signal.category) ?? 0) + 1);
  }
  return [...counts.entries()].sort(([aCategory, aCount], [bCategory, bCount]) => (
    bCount - aCount || aCategory.localeCompare(bCategory)
  ));
}
