import {
  databaseEnvVarForTarget,
  hasDatabaseUrl,
  readBacktestRunDetailFromPostgres,
  readBacktestRunSummariesFromPostgres,
  type BacktestRunDetail,
  type BacktestRunDetailFilters as BacktestRunDetailQueryFilters,
  type BacktestRunSummary,
  type BacktestRunTypeFilter,
  type DatabaseTarget,
} from "@/lib/db";
import { parseQuantSignalFilters } from "@/lib/quant/view";

export type BacktestRunDetailFilters = BacktestRunDetailQueryFilters & {
  preset?: string;
};

export type BacktestRunHistoryReport = {
  generatedAt: string;
  target: DatabaseTarget;
  configured: boolean;
  skipped: boolean;
  reason?: string;
  limit: number;
  runId?: string;
  runType?: BacktestRunTypeFilter;
  runs: BacktestRunSummary[];
};

export type BacktestRunDetailReport = {
  generatedAt: string;
  target: DatabaseTarget;
  configured: boolean;
  skipped: boolean;
  found: boolean;
  reason?: string;
  runId: string;
  tradeLimit: number;
  filters?: BacktestRunDetailFilters;
  truncated: boolean;
  summary: BacktestRunSummary | null;
  trades: BacktestRunDetail["trades"];
  quantSummary?: BacktestRunQuantDetailSummary;
};

export type BacktestRunQuantDetailGroup = {
  group: string;
  count: number;
  winRate: number;
  averageReturn: number;
  medianReturn: number;
  falsePositiveRateProxy: number;
  liquidityImpactProxy: number;
};

export type BacktestRunQuantDetailSummary = {
  tradesAnalyzed: number;
  byFamily: BacktestRunQuantDetailGroup[];
  byLabel: BacktestRunQuantDetailGroup[];
  byCategory: BacktestRunQuantDetailGroup[];
};

type QuantTradePayload = {
  family: string;
  label: string;
  category: string;
  directionAdjustedReturn: number;
  liquidityImpactProxy: number;
  outcome: "win" | "loss";
};

function round(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function median(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function payloadString(payload: Record<string, unknown> | null, key: string): string | null {
  const value = payload?.[key];
  return typeof value === "string" && value.trim() ? value : null;
}

function payloadNumber(payload: Record<string, unknown> | null, key: string): number | null {
  const value = payload?.[key];
  if (value === null || value === undefined) {
    return null;
  }
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizedFilterValue(value: string | null | undefined): string | undefined {
  const normalized = value?.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return normalized || undefined;
}

function detailFilters(filters?: BacktestRunDetailFilters): BacktestRunDetailFilters | undefined {
  const parsed = parseQuantSignalFilters({
    family: filters?.family,
    label: filters?.label,
    preset: filters?.preset,
    category: filters?.category,
  });
  const family = normalizedFilterValue(parsed.family);
  const label = normalizedFilterValue(parsed.label);
  const preset = parsed.preset;
  const category = normalizedFilterValue(parsed.category);
  return family || label || preset || category ? { family, label, preset, category } : undefined;
}

function payloadMatchesFilter(payload: Record<string, unknown> | null, key: keyof BacktestRunDetailFilters, value: string | undefined): boolean {
  return !value || normalizedFilterValue(payloadString(payload, key)) === value;
}

function queryDetailFilters(filters?: BacktestRunDetailFilters): BacktestRunDetailQueryFilters | undefined {
  return filters ? {
    family: filters.family,
    label: filters.label,
    category: filters.category,
  } : undefined;
}

export function filterBacktestRunDetailTrades(
  trades: BacktestRunDetail["trades"],
  filters?: BacktestRunDetailFilters,
): BacktestRunDetail["trades"] {
  const normalized = detailFilters(filters);
  if (!normalized) {
    return trades;
  }
  return trades.filter((trade) => (
    payloadMatchesFilter(trade.payload, "family", normalized.family) &&
    payloadMatchesFilter(trade.payload, "label", normalized.label) &&
    payloadMatchesFilter(trade.payload, "category", normalized.category)
  ));
}

function quantTradePayload(trade: BacktestRunDetail["trades"][number]): QuantTradePayload | null {
  const family = payloadString(trade.payload, "family");
  const label = payloadString(trade.payload, "label");
  const category = payloadString(trade.payload, "category");
  const directionAdjustedReturn = payloadNumber(trade.payload, "directionAdjustedReturn") ?? trade.netRoi;
  if (!family || !label || !category || directionAdjustedReturn === null) {
    return null;
  }
  const payloadOutcome = payloadString(trade.payload, "outcome");
  const outcome = payloadOutcome === "win" || payloadOutcome === "loss"
    ? payloadOutcome
    : directionAdjustedReturn > 0 ? "win" : "loss";
  return {
    family,
    label,
    category,
    directionAdjustedReturn,
    liquidityImpactProxy: payloadNumber(trade.payload, "liquidityImpactProxy") ?? 0,
    outcome,
  };
}

function quantGroupStats(
  trades: QuantTradePayload[],
  getGroup: (trade: QuantTradePayload) => string,
): BacktestRunQuantDetailGroup[] {
  const groups = [...new Set(trades.map(getGroup))].sort();
  return groups.map((group) => {
    const rows = trades.filter((trade) => getGroup(trade) === group);
    const returns = rows.map((trade) => trade.directionAdjustedReturn);
    const losses = rows.filter((trade) => trade.outcome === "loss").length;
    return {
      group,
      count: rows.length,
      winRate: round(rows.filter((trade) => trade.outcome === "win").length / rows.length),
      averageReturn: round(returns.reduce((sum, value) => sum + value, 0) / rows.length),
      medianReturn: round(median(returns)),
      falsePositiveRateProxy: round(losses / rows.length),
      liquidityImpactProxy: round(rows.reduce((sum, trade) => sum + trade.liquidityImpactProxy, 0) / rows.length),
    };
  }).sort((a, b) => (
    b.count - a.count ||
    b.falsePositiveRateProxy - a.falsePositiveRateProxy ||
    b.averageReturn - a.averageReturn ||
    a.group.localeCompare(b.group)
  ));
}

export function summarizePersistedQuantBacktestDetail(
  summary: BacktestRunSummary | null,
  trades: BacktestRunDetail["trades"],
): BacktestRunQuantDetailSummary | undefined {
  if (summary?.runType !== "quant-backtest") {
    return undefined;
  }
  const quantTrades = trades
    .map(quantTradePayload)
    .filter((trade): trade is QuantTradePayload => trade !== null);
  if (quantTrades.length === 0) {
    return undefined;
  }
  return {
    tradesAnalyzed: quantTrades.length,
    byFamily: quantGroupStats(quantTrades, (trade) => trade.family),
    byLabel: quantGroupStats(quantTrades, (trade) => trade.label),
    byCategory: quantGroupStats(quantTrades, (trade) => trade.category),
  };
}

export async function buildBacktestRunHistoryReport(
  target: DatabaseTarget,
  limit: number,
  runId?: string,
  runType?: BacktestRunTypeFilter,
): Promise<BacktestRunHistoryReport> {
  const selectedRunId = runId?.trim() || undefined;
  if (!hasDatabaseUrl(target)) {
    return {
      generatedAt: new Date().toISOString(),
      target,
      configured: false,
      skipped: true,
      reason: `${databaseEnvVarForTarget(target)} is not configured.`,
      limit,
      runId: selectedRunId,
      runType,
      runs: [],
    };
  }
  return {
    generatedAt: new Date().toISOString(),
    target,
    configured: true,
    skipped: false,
    limit,
    runId: selectedRunId,
    runType,
    runs: await readBacktestRunSummariesFromPostgres({ databaseTarget: target, limit, runId: selectedRunId, runType }),
  };
}

export async function buildBacktestRunDetailReport(
  target: DatabaseTarget,
  runId: string | undefined,
  tradeLimit: number,
  filters?: BacktestRunDetailFilters,
): Promise<BacktestRunDetailReport> {
  const selectedRunId = runId?.trim() || "";
  const generatedAt = new Date().toISOString();
  const selectedFilters = detailFilters(filters);
  if (!selectedRunId) {
    return {
      generatedAt,
      target,
      configured: hasDatabaseUrl(target),
      skipped: true,
      found: false,
      reason: "runId is required.",
      runId: selectedRunId,
      tradeLimit,
      filters: selectedFilters,
      truncated: false,
      summary: null,
      trades: [],
    };
  }
  if (!hasDatabaseUrl(target)) {
    return {
      generatedAt,
      target,
      configured: false,
      skipped: true,
      found: false,
      reason: `${databaseEnvVarForTarget(target)} is not configured.`,
      runId: selectedRunId,
      tradeLimit,
      filters: selectedFilters,
      truncated: false,
      summary: null,
      trades: [],
    };
  }

  const detail = await readBacktestRunDetailFromPostgres({
    databaseTarget: target,
    runId: selectedRunId,
    tradeLimit,
    filters: queryDetailFilters(selectedFilters),
  });
  const trades = filterBacktestRunDetailTrades(detail.trades, selectedFilters);
  return {
    generatedAt,
    target,
    configured: true,
    skipped: false,
    found: detail.summary !== null,
    reason: detail.summary ? undefined : "Backtest run was not found.",
    runId: selectedRunId,
    tradeLimit: detail.tradeLimit,
    filters: selectedFilters,
    truncated: detail.truncated,
    summary: detail.summary,
    trades,
    quantSummary: summarizePersistedQuantBacktestDetail(detail.summary, trades),
  };
}
