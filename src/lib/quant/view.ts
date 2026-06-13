import {
  QUANT_SIGNAL_FAMILIES,
  QUANT_SIGNAL_LABELS,
  parseQuantSignalLabel,
  type QuantSignal,
  type QuantSignalFamily,
  type QuantSignalLabel,
  type QuantSignalReport,
} from "@/lib/quant/signals";

export const DEFAULT_QUANT_VIEW_TOP = 120;
export const MAX_QUANT_VIEW_TOP = 300;
export const MAX_QUANT_VIEW_SOURCE_SIGNALS = 840;
export const DEFAULT_QUANT_PAGE_BACKTEST_TOP = 20;
export const DEFAULT_QUANT_PAGE_BACKTEST_MAX_WINDOWS = 4;
export const DEFAULT_QUANT_PAGE_BACKTEST_HORIZON_HOURS = 1;

export type QuantReportFormat = "json" | "csv" | "markdown";

export type QuantSignalFilterState = {
  category?: string;
  family?: QuantSignalFamily;
  label?: QuantSignalLabel;
  top: number;
};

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

export function parseQuantReportFormat(value: string | null | undefined): QuantReportFormat {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "csv") {
    return "csv";
  }
  if (normalized === "markdown" || normalized === "md") {
    return "markdown";
  }
  return "json";
}

export function parseQuantSignalFilters(params: Record<string, string | string[] | undefined>): QuantSignalFilterState {
  const category = firstSearchParam(params.category)?.trim();
  return {
    category: category || undefined,
    family: parseQuantSignalFamily(firstSearchParam(params.family)),
    label: parseQuantSignalLabel(firstSearchParam(params.label)),
    top: boundedTop(params.top),
  };
}

function countsBy<T extends string>(values: T[], all: readonly T[]): Record<T, number> {
  return Object.fromEntries(all.map((key) => [key, values.filter((value) => value === key).length])) as Record<T, number>;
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

export function quantSignalFilterSummary(filters: QuantSignalFilterState): string {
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
