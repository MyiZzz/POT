import type { AssetResearch } from "@/lib/market/assetResearch";
import type { MarketAssetSummary } from "@/lib/market/browser";
import type { ExchangeGraphAudit, ExchangeGraphAuditGuide } from "@/lib/strategies/graph/graphTypes";
import type { SourceHealth, Strategy } from "@/lib/types";

function cell(value: unknown): string {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function listCell(values: string[]): string {
  return values.join("; ");
}

function strategyIconUrls(strategy: Strategy): string[] {
  return [...new Set([
    ...strategy.steps.flatMap((step) => [step.assetIconUrl, step.outputAssetIconUrl]),
    ...strategy.sourceRefs.map((ref) => ref.iconUrl),
  ].filter((url): url is string => Boolean(url)))].sort();
}

export function strategiesCsv(strategies: Strategy[]): string {
  const header = [
    "id",
    "type",
    "title",
    "gross_roi",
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
    "risk_reasons",
    "abort_conditions",
    "family_label",
    "asset_icon_urls",
  ];
  const rows = strategies.map((strategy) => [
    strategy.id,
    strategy.type,
    strategy.title,
    strategy.grossRoi,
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
    listCell(strategy.riskReasons),
    listCell(strategy.rejectConditions),
    strategy.familyLabel,
    listCell(strategyIconUrls(strategy)),
  ]);
  return [header, ...rows].map((row) => row.map(cell).join(",")).join("\n");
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

export function marketAssetsCsv(assets: MarketAssetSummary[]): string {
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
  ];
  const rows = assets.map((asset) => [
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
  ]);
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
