import type { AssetResearch } from "@/lib/market/assetResearch";
import { priceInUnit, sourceSpreadInUnit, type MarketAssetSummary, type MarketPriceUnit, type MarketSortKey } from "@/lib/market/browser";
import type { IngestionStatus, PublicDatabaseStatus } from "@/lib/ingestion/status";
import type { BacktestRunDetailReport, BacktestRunHistoryReport } from "@/lib/reports/backtestHistory";
import { backtestRunParameterSummary, type BacktestReplayParameters } from "@/lib/reports/markdown";
import type { SyncPullResult } from "@/lib/db/syncPull";
import type { StrategyBenchmarkReport } from "@/lib/strategies/benchmarks";
import type { StrategyFamilyComparisonSummary } from "@/lib/strategies/familyComparison";
import type { ExchangeGraphAudit, ExchangeGraphAuditGuide } from "@/lib/strategies/graph/graphTypes";
import type { ScannerStrategyFilters, ScannerStrategyGraphCaps } from "@/lib/strategies/strategyFilters";
import type { BacktestResult, SourceHealth, Strategy } from "@/lib/types";

function cell(value: unknown): string {
  const text = typeof value === "string" && /^[=+\-@\t\r]/.test(value)
    ? `'${value}`
    : String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function listCell(values: string[]): string {
  return values.join("; ");
}

function boolCell(value: boolean): string {
  return value ? "yes" : "no";
}

function nullableBoolCell(value: boolean | null | undefined): string {
  return value === null || value === undefined ? "unknown" : boolCell(value);
}

function safeText(value: string | null | undefined): string {
  const text = value ?? "";
  const withoutUrls = text.replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted database url]");
  return withoutUrls.replace(/((?:password|credential|secret|token)[\w-]*=)[^\s;,]+/gi, "$1[redacted]");
}

function safeCell(value: unknown): string {
  return cell(safeText(value === null || value === undefined ? "" : String(value)));
}

function safeListCell(values: string[]): string {
  return listCell(values.map(safeText));
}

function payloadText(payload: Record<string, unknown> | null, key: string): string {
  const value = payload?.[key];
  return value === null || value === undefined ? "" : safeText(String(value));
}

function payloadNumber(payload: Record<string, unknown> | null, key: string): number | "" {
  const value = payload?.[key];
  if (value === null || value === undefined) {
    return "";
  }
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : "";
}

function latestRunStatus(database: PublicDatabaseStatus): string {
  return database.overview?.latestIngestionRun?.status ?? "";
}

function latestRunErrors(database: PublicDatabaseStatus): string {
  return safeListCell(database.overview?.latestIngestionRun?.errorMessages ?? []);
}

function strategyIconUrls(strategy: Strategy): string[] {
  return [...new Set([
    ...strategy.steps.flatMap((step) => [step.assetIconUrl, step.outputAssetIconUrl]),
    ...strategy.sourceRefs.map((ref) => ref.iconUrl),
  ].filter((url): url is string => Boolean(url)))].sort();
}

function strategySourceRefsCell(strategy: Strategy): string {
  return listCell(strategy.sourceRefs.map((ref) => {
    const asset = ref.assetId ?? ref.assetName ?? "";
    return [
      `source=${safeText(ref.sourceId)}`,
      asset ? `asset=${safeText(asset)}` : "",
      ref.category ? `category=${safeText(ref.category)}` : "",
      `captured=${safeText(ref.capturedAt)}`,
      `field=${safeText(ref.priceField)}`,
      ref.priceEx === undefined ? "" : `price_ex=${ref.priceEx}`,
    ].filter(Boolean).join("|");
  }));
}

type ManualArbitrageReportCsvRow = {
  rowType: string;
  section: string;
  name?: string;
  value?: unknown;
  strategyId?: string;
  strategyType?: string;
  title?: string;
  grossRoi?: number;
  sourceDisagreement?: number;
  spreadPersistence?: number;
  routeIdealGrossRoi?: number;
  routeRealizedGrossRoi?: number;
  routeRoundingRoiDrag?: number;
  routeEvaluatedSizeCount?: number;
  routeSelectedSizeEx?: number;
  routeSizingNetRoiMin?: number;
  routeSizingNetRoiMax?: number;
  netRoi?: number;
  expectedNextHourNetRoi?: number;
  netProfitEx?: number;
  volumeMinEx?: number;
  maxSizeEx?: number;
  riskLevel?: string;
  sourceIds?: string;
  sourceStatus?: string;
  freshnessMinutes?: number | null;
  count?: number;
  winRate?: number;
  notes?: string;
};

function manualArbitrageReportRow(row: ManualArbitrageReportCsvRow): unknown[] {
  return [
    row.rowType,
    row.section,
    row.name ?? "",
    row.value ?? "",
    row.strategyId ?? "",
    row.strategyType ?? "",
    row.title ?? "",
    row.grossRoi ?? "",
    row.sourceDisagreement ?? "",
    row.spreadPersistence ?? "",
    row.routeIdealGrossRoi ?? "",
    row.routeRealizedGrossRoi ?? "",
    row.routeRoundingRoiDrag ?? "",
    row.routeEvaluatedSizeCount ?? "",
    row.routeSelectedSizeEx ?? "",
    row.routeSizingNetRoiMin ?? "",
    row.routeSizingNetRoiMax ?? "",
    row.netRoi ?? "",
    row.expectedNextHourNetRoi ?? "",
    row.netProfitEx ?? "",
    row.volumeMinEx ?? "",
    row.maxSizeEx ?? "",
    row.riskLevel ?? "",
    row.sourceIds ?? "",
    row.sourceStatus ?? "",
    row.freshnessMinutes ?? "",
    row.count ?? "",
    row.winRate ?? "",
    "research-only; does not execute trades, clicks, orders, or game input",
    safeText(row.notes),
  ];
}

export function manualArbitrageReportCsv(report: {
  generatedAt: string;
  sourceHealth: SourceHealth[];
  graphAudit: ExchangeGraphAudit;
  graphAuditGuide: ExchangeGraphAuditGuide;
  strategies: Strategy[];
  backtest: BacktestResult;
}): string {
  const header = [
    "row_type",
    "section",
    "name",
    "value",
    "strategy_id",
    "strategy_type",
    "title",
    "gross_roi",
    "source_disagreement",
    "spread_persistence",
    "route_ideal_gross_roi",
    "route_realized_gross_roi",
    "route_rounding_roi_drag",
    "route_evaluated_size_count",
    "route_selected_size_ex",
    "route_sizing_net_roi_min",
    "route_sizing_net_roi_max",
    "net_roi",
    "expected_next_hour_net_roi",
    "net_profit_ex",
    "volume_min_ex",
    "max_size_ex",
    "risk_level",
    "source_ids",
    "source_status",
    "freshness_minutes",
    "count",
    "win_rate",
    "manual_boundary",
    "notes",
  ];
  const rows: ManualArbitrageReportCsvRow[] = [
    { rowType: "summary", section: "report", name: "generated_at", value: report.generatedAt },
    { rowType: "summary", section: "report", name: "strategy_count", value: report.strategies.length },
    { rowType: "summary", section: "report", name: "backtest_trades", value: report.backtest.trades.length },
    {
      rowType: "graph_metric",
      section: "route_graph",
      name: "retained_edges",
      value: report.graphAudit.retainedEdges,
      count: report.graphAudit.eligibleEdges,
      notes: `pressure: ${report.graphAuditGuide.pressure}`,
    },
    {
      rowType: "graph_metric",
      section: "route_graph",
      name: "dropped_edges",
      value: report.graphAudit.maxEdgesDropped + report.graphAudit.maxOutgoingDropped,
      notes: report.graphAuditGuide.summary,
    },
    ...report.graphAuditGuide.items.map((item) => ({
      rowType: "graph_metric",
      section: "route_graph",
      name: item.label,
      value: item.value,
      notes: `${item.meaning} ${item.action}`,
    })),
    ...report.sourceHealth.map((source) => ({
      rowType: "source_health",
      section: "sources",
      name: source.sourceId,
      value: source.sampleItemCount,
      sourceStatus: source.status,
      freshnessMinutes: source.freshnessMinutes,
      notes: source.errorMessage ?? source.rateLimitPolicy,
    })),
    ...report.strategies.map((strategy) => ({
      rowType: "strategy",
      section: "strategies",
      strategyId: strategy.id,
      strategyType: strategy.type,
      title: strategy.title,
      grossRoi: strategy.grossRoi,
      sourceDisagreement: strategy.sourceDisagreement,
      spreadPersistence: strategy.spreadPersistence,
      routeIdealGrossRoi: strategy.routeIdealGrossRoi,
      routeRealizedGrossRoi: strategy.routeRealizedGrossRoi,
      routeRoundingRoiDrag: strategy.routeRoundingRoiDrag,
      routeEvaluatedSizeCount: strategy.routeEvaluatedSizeCount,
      routeSelectedSizeEx: strategy.routeSelectedSizeEx,
      routeSizingNetRoiMin: strategy.routeSizingNetRoiMin,
      routeSizingNetRoiMax: strategy.routeSizingNetRoiMax,
      netRoi: strategy.netRoi,
      expectedNextHourNetRoi: strategy.expectedNetRoiNext1h,
      netProfitEx: strategy.netProfitEx,
      volumeMinEx: strategy.volumeMinEx,
      maxSizeEx: strategy.maxRecommendedSizeEx,
      riskLevel: strategy.riskLevel,
      sourceIds: listCell([...new Set(strategy.sourceRefs.map((ref) => ref.sourceId))].sort()),
      freshnessMinutes: strategy.freshnessMinutes,
      notes: listCell([...strategy.riskReasons, ...strategy.rejectConditions]),
    })),
    { rowType: "backtest_summary", section: "backtest", name: "total_net_roi", value: report.backtest.totalNetRoi },
    { rowType: "backtest_summary", section: "backtest", name: "average_net_roi", value: report.backtest.averageNetRoi },
    { rowType: "backtest_summary", section: "backtest", name: "median_net_roi", value: report.backtest.medianNetRoi },
    { rowType: "backtest_summary", section: "backtest", name: "max_drawdown", value: report.backtest.maxDrawdown },
    { rowType: "backtest_summary", section: "backtest", name: "false_positive_proxy", value: report.backtest.falsePositiveRateProxy },
    ...Object.entries(report.backtest.byType).map(([type, stats]) => ({
      rowType: "backtest_by_type",
      section: "backtest",
      name: type,
      value: stats.netRoi,
      count: stats.count,
      winRate: stats.winRate,
    })),
    ...Object.entries(report.backtest.failureReasons).map(([reason, count]) => ({
      rowType: "backtest_failure",
      section: "backtest",
      name: reason,
      count,
    })),
  ];

  return [header, ...rows.map(manualArbitrageReportRow)].map((row) => row.map(cell).join(",")).join("\n");
}

export type StrategyScanCsvContext = {
  generatedAt: string;
  candidateCount: number;
  filteredCount: number;
  candidateFamilySummary: StrategyFamilyComparisonSummary;
  filteredFamilySummary: StrategyFamilyComparisonSummary;
  top: number;
  pool: number;
  filters: ScannerStrategyFilters;
  graphCaps: ScannerStrategyGraphCaps;
};

function strategyScanContextHeader(context?: StrategyScanCsvContext): string[] {
  return context ? [
    "scan_row_type",
    "scan_generated_at",
    "candidate_count",
    "filtered_count",
    "candidate_baseline_count",
    "candidate_experimental_count",
    "filtered_baseline_count",
    "filtered_experimental_count",
    "filter_top",
    "filter_pool",
    "filter_min_roi_pct",
    "filter_min_liquidity_score",
    "filter_min_spread_persistence_pct",
    "filter_max_source_disagreement_pct",
    "filter_risk",
    "filter_type",
    "filter_family",
    "filter_source_id",
    "filter_freshness",
    "graph_max_edges",
    "graph_max_outgoing",
  ] : [];
}

function strategyScanContextRow(context?: StrategyScanCsvContext, rowType = "strategy"): unknown[] {
  return context ? [
    rowType,
    context.generatedAt,
    context.candidateCount,
    context.filteredCount,
    context.candidateFamilySummary.baselineCandidateCount,
    context.candidateFamilySummary.experimentalCandidateCount,
    context.filteredFamilySummary.baselineCandidateCount,
    context.filteredFamilySummary.experimentalCandidateCount,
    context.top,
    context.pool,
    context.filters.minRoiPct,
    context.filters.minLiquidityScore,
    context.filters.minSpreadPersistencePct,
    context.filters.maxSourceDisagreementPct,
    context.filters.risk,
    context.filters.type,
    context.filters.family,
    context.filters.sourceId,
    context.filters.freshness,
    context.graphCaps.graphMaxEdges ?? "",
    context.graphCaps.graphMaxOutgoing ?? "",
  ] : [];
}

export function strategiesCsv(strategies: Strategy[], context?: StrategyScanCsvContext): string {
  const strategyHeader = [
    "id",
    "type",
    "title",
    "gross_roi",
    "source_disagreement",
    "spread_persistence",
    "route_ideal_gross_roi",
    "route_realized_gross_roi",
    "route_rounding_roi_drag",
    "route_evaluated_size_count",
    "route_selected_size_ex",
    "route_sizing_net_roi_min",
    "route_sizing_net_roi_max",
    "net_roi",
    "expected_next_hour_net_roi",
    "fill_probability",
    "capital_required_ex",
    "gross_profit_ex",
    "net_profit_ex",
    "volume_min_ex",
    "max_recommended_size_ex",
    "rounding_loss_ex",
    "total_wear_ex",
    "gold_cost",
    "gold_cost_ex_equivalent",
    "slippage_wear_ex",
    "stale_data_wear_ex",
    "source_disagreement_wear_ex",
    "volatility_wear_ex",
    "prediction_score",
    "liquidity_score",
    "risk_level",
    "freshness_minutes",
    "source_ids",
    "source_refs",
    "playbook_steps",
    "risk_reasons",
    "abort_conditions",
    "family_label",
    "asset_icon_urls",
  ];
  const contextHeader = strategyScanContextHeader(context);
  const header = [
    ...strategyHeader,
    ...contextHeader,
  ];
  const rows = strategies.map((strategy) => [
    strategy.id,
    strategy.type,
    strategy.title,
    strategy.grossRoi,
    strategy.sourceDisagreement,
    strategy.spreadPersistence,
    strategy.routeIdealGrossRoi ?? "",
    strategy.routeRealizedGrossRoi ?? "",
    strategy.routeRoundingRoiDrag ?? "",
    strategy.routeEvaluatedSizeCount ?? "",
    strategy.routeSelectedSizeEx ?? "",
    strategy.routeSizingNetRoiMin ?? "",
    strategy.routeSizingNetRoiMax ?? "",
    strategy.netRoi,
    strategy.expectedNetRoiNext1h,
    strategy.fillProbabilityEstimate,
    strategy.capitalRequiredEx,
    strategy.grossProfitEx,
    strategy.netProfitEx,
    strategy.volumeMinEx,
    strategy.maxRecommendedSizeEx,
    strategy.roundingLossEx,
    strategy.wear.totalWearEx,
    strategy.wear.goldCost,
    strategy.wear.goldCostExEquivalent,
    strategy.wear.slippageWearEx,
    strategy.wear.staleDataWearEx,
    strategy.wear.sourceDisagreementWearEx,
    strategy.wear.volatilityWearEx,
    strategy.predictionScore,
    strategy.liquidityScore,
    strategy.riskLevel,
    strategy.freshnessMinutes,
    listCell([...new Set(strategy.sourceRefs.map((ref) => ref.sourceId))].sort()),
    strategySourceRefsCell(strategy),
    listCell(strategy.manualExecution),
    listCell(strategy.riskReasons),
    listCell(strategy.rejectConditions),
    strategy.familyLabel,
    listCell(strategyIconUrls(strategy)),
    ...strategyScanContextRow(context),
  ]);
  if (rows.length === 0 && context) {
    rows.push([
      ...Array.from({ length: strategyHeader.length }, () => ""),
      ...strategyScanContextRow(context, "scan_context"),
    ]);
  }
  return [header, ...rows].map((row) => row.map(cell).join(",")).join("\n");
}

export function strategyDetailCsv(
  strategy: Strategy,
  options: {
    generatedAt: string;
    nextValidationTarget: string;
    benchmarkFamily?: StrategyBenchmarkReport["families"][number] | null;
  },
): string {
  const benchmark = options.benchmarkFamily;
  const gate = benchmark?.promotionGate ?? null;
  const header = [
    "generated_at",
    "next_validation_target",
    "strategy_id",
    "type",
    "family_label",
    "title",
    "risk_level",
    "gross_roi",
    "source_disagreement",
    "spread_persistence",
    "route_ideal_gross_roi",
    "route_realized_gross_roi",
    "route_rounding_roi_drag",
    "route_evaluated_size_count",
    "route_selected_size_ex",
    "route_sizing_net_roi_min",
    "route_sizing_net_roi_max",
    "net_roi",
    "expected_next_hour_net_roi",
    "gross_profit_ex",
    "net_profit_ex",
    "capital_required_ex",
    "volume_min_ex",
    "max_recommended_size_ex",
    "fill_probability",
    "liquidity_score",
    "prediction_score",
    "freshness_minutes",
    "source_ids",
    "source_refs",
    "playbook_steps",
    "asset_icon_urls",
    "risk_reasons",
    "abort_conditions",
    "benchmark_type",
    "benchmark_label",
    "benchmark_recommendation",
    "benchmark_reason",
    "benchmark_baseline",
    "benchmark_candidate_count",
    "benchmark_promoted_count",
    "benchmark_rejected_count",
    "benchmark_net_roi_median",
    "benchmark_average_source_disagreement",
    "benchmark_average_spread_persistence",
    "benchmark_average_fill_probability",
    "benchmark_average_liquidity_score",
    "false_positive_proxy",
    "drawdown_status",
    "drawdown_trade_count",
    "persistence_status",
    "persistence_observed_windows",
    "promotion_gate_failures",
    "baseline_median_net_roi",
    "minimum_median_net_roi",
    "median_roi_ratio",
    "median_roi_gate",
    "liquidity_gate",
    "fill_gate",
    "risk_gate",
    "manual_boundary",
  ];
  const row = [
    options.generatedAt,
    options.nextValidationTarget,
    strategy.id,
    strategy.type,
    strategy.familyLabel,
    strategy.title,
    strategy.riskLevel,
    strategy.grossRoi,
    strategy.sourceDisagreement,
    strategy.spreadPersistence,
    strategy.routeIdealGrossRoi ?? "",
    strategy.routeRealizedGrossRoi ?? "",
    strategy.routeRoundingRoiDrag ?? "",
    strategy.routeEvaluatedSizeCount ?? "",
    strategy.routeSelectedSizeEx ?? "",
    strategy.routeSizingNetRoiMin ?? "",
    strategy.routeSizingNetRoiMax ?? "",
    strategy.netRoi,
    strategy.expectedNetRoiNext1h,
    strategy.grossProfitEx,
    strategy.netProfitEx,
    strategy.capitalRequiredEx,
    strategy.volumeMinEx,
    strategy.maxRecommendedSizeEx,
    strategy.fillProbabilityEstimate,
    strategy.liquidityScore,
    strategy.predictionScore,
    strategy.freshnessMinutes,
    listCell([...new Set(strategy.sourceRefs.map((ref) => ref.sourceId))].sort()),
    strategySourceRefsCell(strategy),
    listCell(strategy.manualExecution),
    listCell(strategyIconUrls(strategy)),
    listCell(strategy.riskReasons),
    listCell(strategy.rejectConditions),
    benchmark?.type ?? "",
    benchmark?.label ?? "",
    benchmark?.recommendation ?? "",
    benchmark?.reason ?? "",
    benchmark?.benchmarkBaseline ?? "",
    benchmark?.candidateCount ?? "",
    benchmark?.promotedCount ?? "",
    benchmark?.rejectedCount ?? "",
    benchmark?.netRoiMedian ?? "",
    benchmark?.averageSourceDisagreement ?? "",
    benchmark?.averageSpreadPersistence ?? "",
    benchmark?.averageFillProbability ?? "",
    benchmark?.averageLiquidityScore ?? "",
    benchmark?.falsePositiveProxy ?? "",
    benchmark?.drawdownEvidence.status ?? "",
    benchmark?.drawdownEvidence.tradeCount ?? "",
    benchmark?.persistenceEvidence.status ?? "",
    benchmark?.persistenceEvidence.observedWindows ?? "",
    gate ? listCell(gate.failures) : "",
    gate?.baselineMedianNetRoi ?? "",
    gate?.minimumMedianNetRoi ?? "",
    gate?.medianNetRoiRatio ?? "",
    gate ? (gate.medianRoiPass ? "pass" : "fail") : "",
    gate ? (gate.liquidityPass ? "pass" : "fail") : "",
    gate ? (gate.fillPass ? "pass" : "fail") : "",
    gate ? (gate.highRiskPass ? "pass" : "fail") : "",
    "research-only; does not execute trades, clicks, orders, or game input",
  ];
  return [header, row].map((csvRow) => csvRow.map(cell).join(",")).join("\n");
}

export function strategyDetailNotFoundCsv(id: string, recipe: { inputAssetName: string; outputAssetName: string } | undefined): string {
  const header = ["ok", "error", "strategy_id", "recipe", "notes"];
  const row = [
    "false",
    "strategy_not_found",
    id,
    recipe ? `${recipe.inputAssetName} -> ${recipe.outputAssetName}` : "",
    "The strategy id is not present in the current scan.",
  ];
  return [header, row].map((csvRow) => csvRow.map(cell).join(",")).join("\n");
}

export function backtestReplayCsv(result: BacktestResult, parameters: BacktestReplayParameters): string {
  const header = [
    "row_type",
    "from",
    "to",
    "league",
    "parameter_capital_ex",
    "scan_top",
    "min_roi",
    "min_liquidity",
    "max_trades_per_window",
    "max_trades_per_type",
    "replay_capital_ex",
    "total_gross_roi",
    "total_net_roi",
    "average_net_roi",
    "median_net_roi",
    "win_rate",
    "false_positive_proxy",
    "max_drawdown",
    "capital_utilization",
    "gold_consumed",
    "strategies_generated",
    "strategies_rejected",
    "strategy_type",
    "type_trade_count",
    "type_net_roi",
    "type_win_rate",
    "failure_reason",
    "failure_count",
    "trade_index",
    "trade_strategy_id",
    "trade_type",
    "opened_at",
    "closed_at",
    "trade_net_roi",
    "trade_net_profit_ex",
    "trade_capital_used_ex",
    "trade_gold_consumed",
    "trade_outcome",
    "trade_reason",
    "manual_boundary",
  ];
  const shared = [
    result.from,
    result.to,
    result.league,
    parameters.capitalEx,
    parameters.scanTop,
    parameters.minRoi,
    parameters.minLiquidity,
    parameters.maxTradesPerWindow,
    parameters.maxTradesPerType,
    result.capitalEx,
    result.totalGrossRoi,
    result.totalNetRoi,
    result.averageNetRoi,
    result.medianNetRoi,
    result.winRate,
    result.falsePositiveRateProxy,
    result.maxDrawdown,
    result.capitalUtilization,
    result.goldConsumed,
    result.strategiesGenerated,
    result.strategiesRejected,
  ];
  const manualBoundary = "research-only; does not execute trades, clicks, orders, or game input";
  const emptyTypeColumns = ["", "", "", ""];
  const emptyFailureColumns = ["", ""];
  const emptyTradeColumns = ["", "", "", "", "", "", "", "", "", "", ""];
  const rows = [
    ["summary", ...shared, ...emptyTypeColumns, ...emptyFailureColumns, ...emptyTradeColumns, manualBoundary],
    ...Object.entries(result.byType).map(([type, stats]) => [
      "by_type",
      ...shared,
      type,
      stats.count,
      stats.netRoi,
      stats.winRate,
      ...emptyFailureColumns,
      ...emptyTradeColumns,
      manualBoundary,
    ]),
    ...Object.entries(result.failureReasons).map(([reason, count]) => [
      "failure_reason",
      ...shared,
      ...emptyTypeColumns,
      safeText(reason),
      count,
      ...emptyTradeColumns,
      manualBoundary,
    ]),
    ...result.trades.map((trade, index) => [
      "trade",
      ...shared,
      ...emptyTypeColumns,
      ...emptyFailureColumns,
      index + 1,
      safeText(trade.strategyId),
      trade.type,
      trade.openedAt,
      trade.closedAt,
      trade.netRoi,
      trade.netProfitEx,
      trade.capitalUsedEx,
      trade.goldConsumed,
      trade.outcome,
      safeText(trade.reason),
      manualBoundary,
    ]),
  ];
  return [header, ...rows].map((csvRow) => csvRow.map(cell).join(",")).join("\n");
}

export function sourceHealthCsv(health: SourceHealth[]): string {
  const header = [
    "source_id",
    "status",
    "last_checked_at",
    "freshness_minutes",
    "sample_item_count",
    "error_message",
  ];
  const rows = health.map((item) => [
    item.sourceId,
    item.status,
    item.lastCheckedAt,
    item.freshnessMinutes ?? "",
    item.sampleItemCount,
    item.errorMessage ?? "",
  ]);
  return [header, ...rows].map((row) => row.map(cell).join(",")).join("\n");
}

export function backtestRunHistoryCsv(report: BacktestRunHistoryReport): string {
  const header = [
    "generated_at",
    "target",
    "configured",
    "skipped",
    "reason",
    "limit",
    "run_filter",
    "run_type_filter",
    "run_id",
    "run_type",
    "run_generated_at",
    "league",
    "realm",
    "from",
    "to",
    "trade_count",
    "capital_ex",
    "total_net_roi",
    "win_rate",
    "max_drawdown",
    "parameters",
  ];
  const reportColumns = [
    report.generatedAt,
    report.target,
    report.configured,
    report.skipped,
    safeText(report.reason),
    report.limit,
    safeText(report.runId),
    report.runType ?? "",
  ];
  const rows = report.runs.length ? report.runs.map((run) => [
    ...reportColumns,
    safeText(run.runId),
    run.runType,
    run.generatedAt,
    run.league,
    run.realm,
    run.from,
    run.to,
    run.tradeCount,
    run.capitalEx ?? "",
    run.totalNetRoi ?? "",
    run.winRate ?? "",
    run.maxDrawdown ?? "",
    backtestRunParameterSummary(run.parameters),
  ]) : [[...reportColumns, "", "", "", "", "", "", "", "", "", "", "", "", "n/a"]];
  return [header, ...rows].map((row) => row.map(cell).join(",")).join("\n");
}

export function backtestRunDetailCsv(report: BacktestRunDetailReport): string {
  const header = [
    "generated_at",
    "target",
    "configured",
    "skipped",
    "found",
    "reason",
    "run_id",
    "trade_limit",
    "filter_family",
    "filter_label",
    "filter_preset",
    "filter_category",
    "truncated",
    "summary_run_type",
    "league",
    "realm",
    "from",
    "to",
    "capital_ex",
    "total_net_roi",
    "win_rate",
    "max_drawdown",
    "stored_trade_count",
    "trade_index",
    "strategy_id",
    "opened_at",
    "closed_at",
    "net_roi",
    "payload_strategy_id",
    "family",
    "label",
    "category",
    "outcome",
    "direction_adjusted_return",
    "liquidity_impact_proxy",
  ];
  const summary = report.summary;
  const reportColumns = [
    report.generatedAt,
    report.target,
    report.configured,
    report.skipped,
    report.found,
    safeText(report.reason),
    safeText(report.runId),
    report.tradeLimit,
    safeText(report.filters?.family),
    safeText(report.filters?.label),
    safeText(report.filters?.preset),
    safeText(report.filters?.category),
    report.truncated,
    summary?.runType ?? "",
    summary?.league ?? "",
    summary?.realm ?? "",
    summary?.from ?? "",
    summary?.to ?? "",
    summary?.capitalEx ?? "",
    summary?.totalNetRoi ?? "",
    summary?.winRate ?? "",
    summary?.maxDrawdown ?? "",
    summary?.tradeCount ?? "",
  ];
  const rows = report.trades.length ? report.trades.map((trade) => [
    ...reportColumns,
    trade.tradeIndex,
    safeText(trade.strategyId),
    safeText(trade.openedAt),
    safeText(trade.closedAt),
    trade.netRoi ?? "",
    payloadText(trade.payload, "strategyId"),
    payloadText(trade.payload, "family"),
    payloadText(trade.payload, "label"),
    payloadText(trade.payload, "category"),
    payloadText(trade.payload, "outcome"),
    payloadNumber(trade.payload, "directionAdjustedReturn"),
    payloadNumber(trade.payload, "liquidityImpactProxy"),
  ]) : [[...reportColumns, "", "", "", "", "", "", "", "", "", "", "", ""]];
  return [header, ...rows].map((row) => row.map(cell).join(",")).join("\n");
}

export function ingestionStatusCsv(status: IngestionStatus): string {
  const remoteRun = status.databaseTargets.remote.overview?.latestIngestionRun;
  const header = [
    "ok",
    "deployment_provider",
    "deployment_environment",
    "deployment_url",
    "deployment_git_ref",
    "deployment_git_commit_sha",
    "cache_available",
    "cache_freshness",
    "cache_age_minutes",
    "cache_stale_by_minutes",
    "cache_refreshed_at",
    "cache_market_snapshots",
    "cache_exchange_pairs",
    "cache_item_history",
    "cache_daily_market_stats",
    "cache_raw_samples",
    "cache_source_health",
    "strategies_latest_count",
    "backtest_available",
    "backtest_trade_count",
    "remote_configured",
    "remote_connected",
    "remote_migrations_pending",
    "remote_market_snapshot_rows",
    "remote_exchange_pair_rows",
    "remote_latest_snapshot_hour",
    "remote_latest_ingestion_run_id",
    "remote_latest_ingestion_mode",
    "remote_latest_ingestion_source_id",
    "remote_latest_ingestion_status",
    "remote_latest_ingestion_started_at",
    "remote_latest_ingestion_finished_at",
    "remote_latest_ingestion_rows_inserted",
    "remote_latest_ingestion_rows_updated",
    "remote_latest_ingestion_errors",
    "local_configured",
    "local_connected",
    "local_migrations_pending",
    "local_latest_ingestion_status",
    "local_latest_ingestion_errors",
    "cron_production_ready",
    "cron_protected",
    "cron_schedule",
    "cron_target_schedule",
    "cron_fallback_provider",
    "cron_fallback_schedule",
    "cron_missing_requirements",
    "remote_sync_status",
    "local_sync_status",
    "action_items",
    "commands",
  ];
  const actionItems = [
    ...status.cache.freshness.actionItems,
    ...status.cron.actionItems,
    ...(status.syncTargets.remote?.actionItems ?? []),
    ...(status.syncTargets.local?.actionItems ?? []),
  ];
  const row = [
    status.ok,
    status.deployment.provider,
    status.deployment.environment ?? "",
    status.deployment.url ?? "",
    status.deployment.commitRef ?? "",
    status.deployment.commitSha ?? "",
    status.cache.available,
    status.cache.freshness.status,
    status.cache.ageMinutes ?? "",
    status.cache.freshness.staleByMinutes ?? "",
    status.cache.audit?.refreshedAt ?? "",
    status.cache.audit?.marketSnapshots ?? "",
    status.cache.audit?.exchangePairs ?? "",
    status.cache.audit?.itemHistory ?? "",
    status.cache.audit?.dailyMarketStats ?? "",
    status.cache.audit?.rawSamples ?? "",
    status.cache.audit?.sourceHealth ?? "",
    status.strategies.latestCount,
    status.backtest.available,
    status.backtest.tradeCount,
    status.databaseTargets.remote.configured,
    status.databaseTargets.remote.connected,
    status.databaseTargets.remote.migrationsPending,
    status.databaseTargets.remote.overview?.marketSnapshotRows ?? "",
    status.databaseTargets.remote.overview?.exchangePairRows ?? "",
    status.databaseTargets.remote.overview?.latestSnapshotHour ?? "",
    remoteRun?.runId ?? "",
    remoteRun?.mode ?? "",
    remoteRun?.sourceId ?? "",
    latestRunStatus(status.databaseTargets.remote),
    remoteRun?.startedAt ?? "",
    remoteRun?.finishedAt ?? "",
    remoteRun?.rowsInserted ?? "",
    remoteRun?.rowsUpdated ?? "",
    latestRunErrors(status.databaseTargets.remote),
    status.databaseTargets.local.configured,
    status.databaseTargets.local.connected,
    status.databaseTargets.local.migrationsPending,
    latestRunStatus(status.databaseTargets.local),
    latestRunErrors(status.databaseTargets.local),
    status.cron.productionReady,
    status.cron.protected,
    status.cron.schedule,
    status.cron.targetSchedule,
    status.cron.fallbackScheduler.provider,
    status.cron.fallbackScheduler.schedule,
    safeListCell(status.cron.missingRequirements),
    status.syncTargets.remote?.status ?? "",
    status.syncTargets.local?.status ?? "",
    safeListCell([...new Set(actionItems)]),
    safeListCell(status.commands),
  ];
  return [header, row].map((csvRow) => csvRow.map(cell).join(",")).join("\n");
}

export function marketAssetsCsv(assets: MarketAssetSummary[], options: { unit?: MarketPriceUnit; sort?: MarketSortKey } = {}): string {
  const unit = options.unit ?? "ex";
  const sort = options.sort ?? "volume";
  const header = [
    "asset_key",
    "source_id",
    "asset_id",
    "asset_name",
    "category",
    "price_ex",
    "price_div",
    "price_chaos",
    "volume_24h",
    "confidence",
    "source_count",
    "latest_captured_at",
    "selected_sort",
    "selected_unit",
    "selected_unit_price",
    "selected_spread_percent",
    "spread_low_source",
    "spread_high_source",
  ];
  const rows = assets.map((asset) => {
    const spread = sourceSpreadInUnit(asset, unit);
    return [
      asset.assetKey,
      asset.sourceId,
      asset.assetId,
      asset.assetName,
      asset.category,
      asset.priceEx,
      asset.priceDiv,
      asset.priceChaos,
      asset.volume24h,
      asset.confidence,
      asset.sourceCount,
      asset.latestCapturedAt,
      sort,
      unit,
      priceInUnit(asset, unit),
      spread?.percent ?? "",
      spread?.low.sourceId ?? "",
      spread?.high.sourceId ?? "",
    ];
  });
  return [header, ...rows].map((row) => row.map(cell).join(",")).join("\n");
}

export function assetHistoryCsv(asset: AssetResearch): string {
  const header = [
    "asset_key",
    "asset_name",
    "category",
    "row_type",
    "time",
    "price_ex",
    "quantity",
    "day",
    "open_ex",
    "high_ex",
    "low_ex",
    "close_ex",
    "volume",
  ];
  const hourlyRows = asset.history.map((point) => [
    asset.assetKey,
    asset.assetName,
    asset.category,
    "hourly_price",
    point.time,
    point.priceEx,
    point.quantity ?? "",
    "",
    "",
    "",
    "",
    "",
    "",
  ]);
  const dailyRows = asset.dailyOhlcHistory.map((point) => [
    asset.assetKey,
    asset.assetName,
    asset.category,
    "daily_ohlc",
    "",
    "",
    "",
    point.day,
    point.openEx,
    point.highEx,
    point.lowEx,
    point.closeEx,
    point.volume,
  ]);
  const volumeRows = asset.volumeHistory.map((point) => [
    asset.assetKey,
    asset.assetName,
    asset.category,
    "volume",
    point.time,
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    point.volume,
  ]);
  return [header, ...hourlyRows, ...dailyRows, ...volumeRows].map((row) => row.map(cell).join(",")).join("\n");
}

export function assetResearchCsv(asset: AssetResearch): string {
  const header = [
    "asset_key",
    "asset_name",
    "category",
    "latest_captured_at",
    "row_type",
    "asset_price_ex",
    "asset_price_div",
    "asset_price_chaos",
    "asset_volume_24h",
    "asset_confidence",
    "source_count",
    "source_id",
    "source_asset_id",
    "source_captured_at",
    "source_price_ex",
    "source_price_div",
    "source_price_chaos",
    "source_volume_24h",
    "source_confidence",
    "spread_unit",
    "spread_label",
    "spread_available_sources",
    "spread_total_sources",
    "spread_low_source",
    "spread_low_value",
    "spread_high_source",
    "spread_high_value",
    "spread_delta",
    "spread_percent",
    "signal_id",
    "signal_family",
    "signal_label",
    "signal_score",
    "signal_confidence",
    "signal_horizon",
    "signal_reason",
    "day",
    "open_ex",
    "high_ex",
    "low_ex",
    "close_ex",
    "ohlc_volume",
    "time",
    "volume_point",
    "strategy_id",
    "strategy_type",
    "strategy_title",
    "strategy_net_roi",
    "strategy_net_profit_ex",
    "strategy_risk_level",
    "raw_source_id",
    "raw_captured_at",
    "raw_status_code",
    "raw_endpoint",
    "raw_excerpt",
    "manual_boundary",
  ];
  const identity = [
    asset.assetKey,
    safeText(asset.assetName),
    safeText(asset.category),
    asset.latestCapturedAt,
  ];
  const assetMetrics = [
    asset.priceEx,
    asset.priceDiv ?? "",
    asset.priceChaos ?? "",
    asset.volume24h ?? "",
    asset.confidence,
    asset.sourceCount,
  ];
  const manualBoundary = "research-only; does not execute trades, clicks, orders, or game input";
  const emptySourceColumns = ["", "", "", "", "", "", "", ""];
  const emptySpreadColumns = ["", "", "", "", "", "", "", "", "", ""];
  const emptySignalColumns = ["", "", "", "", "", "", ""];
  const emptyOhlcColumns = ["", "", "", "", "", ""];
  const emptyVolumeColumns = ["", ""];
  const emptyStrategyColumns = ["", "", "", "", "", ""];
  const emptyRawColumns = ["", "", "", "", ""];
  const rows = [
    [
      ...identity,
      "summary",
      ...assetMetrics,
      ...emptySourceColumns,
      ...emptySpreadColumns,
      ...emptySignalColumns,
      ...emptyOhlcColumns,
      ...emptyVolumeColumns,
      ...emptyStrategyColumns,
      ...emptyRawColumns,
      manualBoundary,
    ],
    ...asset.sourceComparisons.map((source) => [
      ...identity,
      "source_comparison",
      ...assetMetrics,
      safeText(source.sourceId),
      safeText(source.assetId),
      source.capturedAt,
      source.priceEx,
      source.priceDiv ?? "",
      source.priceChaos ?? "",
      source.volume24h ?? "",
      source.confidence,
      ...emptySpreadColumns,
      ...emptySignalColumns,
      ...emptyOhlcColumns,
      ...emptyVolumeColumns,
      ...emptyStrategyColumns,
      ...emptyRawColumns,
      manualBoundary,
    ]),
    ...(["ex", "div", "chaos"] as const).map((unit) => {
      const spread = asset.sourceSpreads[unit];
      return [
        ...identity,
        "source_spread",
        ...assetMetrics,
        ...emptySourceColumns,
        unit,
        spread?.label ?? "",
        spread?.availableSources ?? 0,
        spread?.totalSources ?? asset.sourceCount,
        spread?.low.sourceId ?? "",
        spread?.low.value ?? "",
        spread?.high.sourceId ?? "",
        spread?.high.value ?? "",
        spread?.delta ?? "",
        spread?.percent ?? "",
        ...emptySignalColumns,
        ...emptyOhlcColumns,
        ...emptyVolumeColumns,
        ...emptyStrategyColumns,
        ...emptyRawColumns,
        manualBoundary,
      ];
    }),
    ...asset.quantSignals.map((signal) => [
      ...identity,
      "quant_signal",
      ...assetMetrics,
      ...emptySourceColumns,
      ...emptySpreadColumns,
      safeText(signal.id),
      signal.family,
      signal.label,
      signal.score,
      signal.confidence,
      signal.horizon,
      safeText(signal.reasons[0]),
      ...emptyOhlcColumns,
      ...emptyVolumeColumns,
      ...emptyStrategyColumns,
      ...emptyRawColumns,
      manualBoundary,
    ]),
    ...asset.dailyOhlcHistory.map((point) => [
      ...identity,
      "daily_ohlc",
      ...assetMetrics,
      ...emptySourceColumns,
      ...emptySpreadColumns,
      ...emptySignalColumns,
      point.day,
      point.openEx,
      point.highEx,
      point.lowEx,
      point.closeEx,
      point.volume,
      ...emptyVolumeColumns,
      ...emptyStrategyColumns,
      ...emptyRawColumns,
      manualBoundary,
    ]),
    ...asset.volumeHistory.map((point) => [
      ...identity,
      "volume_point",
      ...assetMetrics,
      ...emptySourceColumns,
      ...emptySpreadColumns,
      ...emptySignalColumns,
      ...emptyOhlcColumns,
      point.time,
      point.volume,
      ...emptyStrategyColumns,
      ...emptyRawColumns,
      manualBoundary,
    ]),
    ...asset.relatedStrategies.map((strategy) => [
      ...identity,
      "related_strategy",
      ...assetMetrics,
      ...emptySourceColumns,
      ...emptySpreadColumns,
      ...emptySignalColumns,
      ...emptyOhlcColumns,
      ...emptyVolumeColumns,
      strategy.id,
      strategy.type,
      safeText(strategy.title),
      strategy.netRoi,
      strategy.netProfitEx,
      strategy.riskLevel,
      ...emptyRawColumns,
      manualBoundary,
    ]),
    ...asset.rawSourceRefs.map((ref) => [
      ...identity,
      "raw_source_ref",
      ...assetMetrics,
      ...emptySourceColumns,
      ...emptySpreadColumns,
      ...emptySignalColumns,
      ...emptyOhlcColumns,
      ...emptyVolumeColumns,
      ...emptyStrategyColumns,
      safeText(ref.sourceId),
      ref.capturedAt,
      ref.statusCode ?? "",
      safeText(ref.endpoint),
      safeText(ref.excerpt),
      manualBoundary,
    ]),
  ];
  return [header, ...rows].map((row) => row.map(cell).join(",")).join("\n");
}

function assetNotFoundCsv(id: string): string {
  const header = ["ok", "error", "asset_id", "notes"];
  const row = [
    "false",
    "asset_not_found",
    safeText(id),
    "The asset id is not present in the current market browser state.",
  ];
  return [header, row].map((csvRow) => csvRow.map(cell).join(",")).join("\n");
}

export function assetResearchNotFoundCsv(id: string): string {
  return assetNotFoundCsv(id);
}

export function assetHistoryNotFoundCsv(id: string): string {
  return assetNotFoundCsv(id);
}

type SyncPullCsvRow = {
  rowType: string;
  source: string;
  section: string;
  name: string;
  value?: unknown;
  status?: unknown;
  localValue?: unknown;
  pulledValue?: unknown;
  mergedValue?: unknown;
  writeMode?: unknown;
  recommendedAction?: unknown;
  recommendedWriteMode?: unknown;
  notes?: string[];
};

const SYNC_PULL_MANUAL_BOUNDARY = "research-only; does not execute trades, clicks, orders, or game input";

function syncPullCsvRow(row: SyncPullCsvRow): unknown[] {
  return [
    row.rowType,
    row.source,
    row.section,
    row.name,
    row.value ?? "",
    row.status ?? "",
    row.localValue ?? "",
    row.pulledValue ?? "",
    row.mergedValue ?? "",
    row.writeMode ?? "",
    row.recommendedAction ?? "",
    row.recommendedWriteMode ?? "",
    row.notes ? safeListCell(row.notes) : "",
    SYNC_PULL_MANUAL_BOUNDARY,
  ];
}

function syncPullAuditValue(section: string, value: unknown): Partial<SyncPullCsvRow> {
  if (section === "local_before") {
    return { localValue: value };
  }
  if (section === "merged") {
    return { mergedValue: value };
  }
  return { pulledValue: value };
}

function syncPullAuditCsvRows(
  source: string,
  section: "local_before" | "pulled" | "merged",
  audit: SyncPullResult["audit"],
): unknown[][] {
  if (!audit) {
    return [];
  }
  const snapshotHours = audit.snapshotHours;
  return [
    ["refreshed_at", audit.refreshedAt],
    ["league", audit.league],
    ["realm", audit.realm],
    ["assets", audit.assets],
    ["market_snapshots", audit.marketSnapshots],
    ["exchange_pairs", audit.exchangePairs],
    ["item_history_rows", audit.itemHistory],
    ["daily_market_stats", audit.dailyMarketStats],
    ["raw_samples", audit.rawSamples],
    ["source_health_rows", audit.sourceHealth],
    ["snapshot_hours", snapshotHours.length],
    ["first_snapshot_hour", snapshotHours[0] ?? "none"],
    ["latest_snapshot_hour", snapshotHours[snapshotHours.length - 1] ?? "none"],
    ["latest_snapshot_hash", audit.latestSnapshotHash ?? "none"],
  ].map(([name, value]) =>
    syncPullCsvRow({
      rowType: "audit",
      source,
      section,
      name: String(name),
      status: "present",
      ...syncPullAuditValue(section, value),
    }),
  );
}

export function syncPullCsv(result: SyncPullResult): string {
  const source = result.source;
  const comparison = result.comparison;
  const header = [
    "row_type",
    "source",
    "section",
    "name",
    "value",
    "status",
    "local_value",
    "pulled_value",
    "merged_value",
    "write_mode",
    "recommended_action",
    "recommended_write_mode",
    "notes",
    "manual_boundary",
  ];
  const summaryRows = [
    syncPullCsvRow({
      rowType: "summary",
      source,
      section: "result",
      name: "ok",
      value: boolCell(result.ok),
      status: result.ok ? "ok" : "failed",
    }),
    syncPullCsvRow({
      rowType: "summary",
      source,
      section: "result",
      name: "source",
      value: source,
      status: result.ok ? "ok" : "failed",
    }),
    syncPullCsvRow({
      rowType: "summary",
      source,
      section: "result",
      name: "wrote_local_cache",
      value: boolCell(result.wrote),
      status: result.wrote ? "written" : "not_written",
      writeMode: result.writeMode ?? "",
    }),
  ];
  const optionalSummaryRows = [
    result.writeMode
      ? syncPullCsvRow({
          rowType: "summary",
          source,
          section: "result",
          name: "actual_write_mode",
          value: result.writeMode,
          status: "written",
          writeMode: result.writeMode,
        })
      : null,
    result.errorMessage
      ? syncPullCsvRow({
          rowType: "summary",
          source,
          section: "error",
          name: "error",
          value: result.errorMessage,
          status: "failed",
        })
      : null,
    result.comparisonErrorMessage
      ? syncPullCsvRow({
          rowType: "summary",
          source,
          section: "error",
          name: "comparison_error",
          value: result.comparisonErrorMessage,
          status: "warning",
        })
      : null,
  ].filter((row): row is unknown[] => row !== null);
  const actionRows = (result.actionItems ?? []).map((item, index) =>
    syncPullCsvRow({
      rowType: "action_item",
      source,
      section: "recovery",
      name: `item_${index + 1}`,
      value: item,
      status: result.ok ? "info" : "required",
    }),
  );
  const commandRows = (result.commands ?? []).map((command, index) =>
    syncPullCsvRow({
      rowType: "command",
      source,
      section: "next_commands",
      name: `command_${index + 1}`,
      value: command,
      status: result.ok ? "info" : "required",
    }),
  );
  const comparisonRows = comparison
    ? [
        syncPullCsvRow({
          rowType: "comparison",
          source,
          section: "write_safety",
          name: "status",
          value: comparison.status,
          status: comparison.status,
          recommendedAction: comparison.recommendedAction,
          recommendedWriteMode: comparison.recommendedWriteMode ?? "none",
        }),
        syncPullCsvRow({
          rowType: "comparison",
          source,
          section: "write_safety",
          name: "recommended_action",
          value: comparison.recommendedAction,
          status: comparison.status,
          recommendedAction: comparison.recommendedAction,
          recommendedWriteMode: comparison.recommendedWriteMode ?? "none",
        }),
        syncPullCsvRow({
          rowType: "comparison",
          source,
          section: "write_safety",
          name: "recommended_write_mode",
          value: comparison.recommendedWriteMode ?? "none",
          status: comparison.status,
          recommendedAction: comparison.recommendedAction,
          recommendedWriteMode: comparison.recommendedWriteMode ?? "none",
        }),
        syncPullCsvRow({
          rowType: "comparison",
          source,
          section: "write_safety",
          name: "wrote_local_cache",
          value: boolCell(result.wrote),
          status: comparison.status,
          writeMode: result.writeMode ?? "",
          recommendedAction: comparison.recommendedAction,
          recommendedWriteMode: comparison.recommendedWriteMode ?? "none",
        }),
        syncPullCsvRow({
          rowType: "comparison",
          source,
          section: "snapshot",
          name: "latest_snapshot_delta_minutes",
          value: comparison.latestSnapshotDeltaMinutes ?? "unavailable",
          status: comparison.status,
          localValue: comparison.localLatestSnapshotHour ?? "none",
          pulledValue: comparison.pulledLatestSnapshotHour ?? "none",
          recommendedAction: comparison.recommendedAction,
          recommendedWriteMode: comparison.recommendedWriteMode ?? "none",
        }),
        syncPullCsvRow({
          rowType: "comparison",
          source,
          section: "snapshot",
          name: "latest_snapshot_hash_matches",
          value: nullableBoolCell(comparison.latestSnapshotHashMatches),
          status: comparison.status,
          localValue: comparison.localLatestSnapshotHash ?? "none",
          pulledValue: comparison.pulledLatestSnapshotHash ?? "none",
          recommendedAction: comparison.recommendedAction,
          recommendedWriteMode: comparison.recommendedWriteMode ?? "none",
        }),
        ...Object.entries(comparison.rowDeltas).map(([name, value]) =>
          syncPullCsvRow({
            rowType: "row_delta",
            source,
            section: "rows",
            name,
            value,
            status: comparison.rowDeltaDirections[name as keyof typeof comparison.rowDeltaDirections],
            recommendedAction: comparison.recommendedAction,
            recommendedWriteMode: comparison.recommendedWriteMode ?? "none",
          }),
        ),
        syncPullCsvRow({
          rowType: "recommendation",
          source,
          section: "next_step",
          name: "recommended_next_step",
          value: comparison.recommendation,
          status: comparison.status,
          recommendedAction: comparison.recommendedAction,
          recommendedWriteMode: comparison.recommendedWriteMode ?? "none",
        }),
        ...comparison.notes.map((note, index) =>
          syncPullCsvRow({
            rowType: "note",
            source,
            section: "comparison_notes",
            name: `note_${index + 1}`,
            value: note,
            status: comparison.status,
          }),
        ),
      ]
    : [];
  const rows = [
    header,
    ...summaryRows,
    ...optionalSummaryRows,
    ...actionRows,
    ...commandRows,
    ...syncPullAuditCsvRows(source, "local_before", result.localBeforeAudit),
    ...syncPullAuditCsvRows(source, "pulled", result.audit),
    ...syncPullAuditCsvRows(source, "merged", result.mergedAudit),
    ...comparisonRows,
  ];
  return rows.map((row) => row.map(safeCell).join(",")).join("\n");
}

export function routeGraphAuditCsv(audit: ExchangeGraphAudit, guide: ExchangeGraphAuditGuide): string {
  const header = [
    "row_type",
    "label",
    "value",
    "meaning",
    "action",
    "reason",
    "edge",
    "capacity_ex",
    "confidence",
  ];
  const counterRows = [
    ["counter", "input_edges", audit.inputEdges],
    ["counter", "eligible_edges", audit.eligibleEdges],
    ["counter", "retained_edges", audit.retainedEdges],
    ["counter", "retention_pct", guide.retentionPct],
    ["counter", "max_edges", audit.maxEdges],
    ["counter", "max_edges_dropped", audit.maxEdgesDropped],
    ["counter", "adjacency_edges", audit.adjacencyEdges],
    ["counter", "max_outgoing", audit.maxOutgoing],
    ["counter", "max_outgoing_dropped", audit.maxOutgoingDropped],
    ["counter", "duplicate_directed_edges", audit.duplicateDirectedEdges],
    ["counter", "invalid_rate_edges", audit.invalidRateEdges],
    ["counter", "low_confidence_edges", audit.lowConfidenceEdges],
  ].map((row) => [...row, "", "", "", "", "", ""]);
  const guideRows = [
    ["summary", "pressure", guide.pressure, guide.summary, "", "", "", "", ""],
    ...guide.items.map((item) => ["guide", item.label, item.value, item.meaning, item.action, "", "", "", ""]),
  ];
  const droppedRows = audit.droppedEdges.map((edge) => [
    "drop",
    "representative_drop",
    "",
    "",
    "",
    edge.reason,
    edge.key,
    edge.capacity,
    edge.confidence,
  ]);
  return [header, ...counterRows, ...guideRows, ...droppedRows].map((row) => row.map(cell).join(",")).join("\n");
}
