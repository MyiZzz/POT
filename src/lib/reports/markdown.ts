import { ex, percent, score } from "@/lib/market/currencyUnits";
import type { BacktestRunDetailReport, BacktestRunHistoryReport, BacktestRunQuantDetailGroup } from "@/lib/reports/backtestHistory";
import type { SyncPullResult } from "@/lib/db/syncPull";
import type { AssetResearch } from "@/lib/market/assetResearch";
import type { MarketAssetSummary, MarketPriceUnit, MarketSortKey } from "@/lib/market/browser";
import type { QuantSignalBacktestReport, QuantSignalBacktestStats } from "@/lib/quant/backtest";
import type { QuantSignalReport } from "@/lib/quant/signals";
import type { QuantBacktestExportContext, QuantSignalExportContext } from "@/lib/reports/quantCsv";
import type { IngestionStatus, PublicDatabaseStatus } from "@/lib/ingestion/status";
import type { ExchangeGraphAudit, ExchangeGraphAuditGuide } from "@/lib/strategies/graph/graphTypes";
import type { StrategyBenchmarkReport } from "@/lib/strategies/benchmarks";
import { summarizeStrategyFamilies } from "@/lib/strategies/familyComparison";
import type { BacktestResult, SourceHealth, Strategy } from "@/lib/types";

export function sourceHealthMarkdown(health: SourceHealth[]): string {
  const rows = health.map((item) =>
    `| ${markdownCell(item.sourceId)} | ${markdownCell(item.status)} | ${markdownCell(item.lastCheckedAt)} | ${markdownCell(item.freshnessMinutes)} | ${markdownCell(item.sampleItemCount)} | ${markdownCell(item.errorMessage)} |`,
  );
  const problemSources = health.filter((item) => item.status !== "ok");
  const downSources = health.filter((item) => item.status === "down");
  const degradedSources = health.filter((item) => item.status === "degraded");
  const disabledSources = health.filter((item) => item.status === "disabled");
  const actionItems = sourceHealthActionItems(problemSources);
  return [
    "| source | status | last_checked_at | freshness_min | sample_item_count | error |",
    "|---|---:|---|---:|---:|---|",
    ...rows,
    "",
    "## Summary",
    `- ok: ${health.filter((item) => item.status === "ok").length}`,
    `- degraded: ${degradedSources.length}`,
    `- down: ${downSources.length}`,
    `- disabled: ${disabledSources.length}`,
    "",
    "## Action Items",
    ...actionItems.map((item) => `- ${item}`),
    "",
    "## Next Commands",
    "- npm run cli -- sources validate --format markdown",
    "- npm run cli -- data refresh --dry-run --format markdown",
    "- npm run cli -- ingestion status --format markdown",
  ].join("\n");
}

function sourceHealthActionItems(problemSources: SourceHealth[]): string[] {
  if (!problemSources.length) {
    return ["No source action is required."];
  }
  return problemSources.map((item) => {
    if (item.status === "disabled") {
      return `${item.sourceId} is disabled; leave it disabled unless credentials, access terms, and ingestion scope are approved.`;
    }
    const error = item.errorMessage ? `: ${item.errorMessage}` : ".";
    return `Review ${item.sourceId} ${item.status} source health${error}`;
  });
}

export function marketAssetsMarkdown(input: {
  refreshedAt: string;
  league: string;
  realm: string;
  assets: MarketAssetSummary[];
  categories: { category: string; count: number }[];
  filters?: { category?: string; query?: string; unit?: MarketPriceUnit; sort?: MarketSortKey };
}): string {
  const assetRows = input.assets.map((asset, index) =>
    `| ${index + 1} | ${markdownCell(asset.assetName)} | ${markdownCell(asset.category)} | ${ex(asset.priceEx)} | ${maybeCurrency(asset.priceDiv, "Div")} | ${maybeCurrency(asset.priceChaos, "Chaos")} | ${maybeNumber(asset.volume24h)} | ${percent(asset.confidence)} | ${asset.sourceCount} | ${markdownCell(asset.latestCapturedAt)} |`,
  );
  const categoryRows = input.categories.map((category) =>
    `| ${markdownCell(category.category)} | ${category.count} |`,
  );
  return [
    "# Market Assets",
    "",
    `- refreshed at: ${input.refreshedAt}`,
    `- league: ${input.league}`,
    `- realm: ${input.realm}`,
    `- assets: ${input.assets.length}`,
    input.filters?.category ? `- category filter: ${input.filters.category}` : null,
    input.filters?.query ? `- query filter: ${input.filters.query}` : null,
    input.filters?.unit ? `- unit: ${input.filters.unit}` : null,
    input.filters?.sort ? `- sort: ${input.filters.sort}` : null,
    "",
    "## Categories",
    "",
    "| category | count |",
    "|---|---:|",
    ...(categoryRows.length ? categoryRows : ["| none | 0 |"]),
    "",
    "## Assets",
    "",
    "| rank | asset | category | price_ex | price_div | price_chaos | volume_24h | confidence | sources | latest |",
    "|---:|---|---|---:|---:|---:|---:|---:|---:|---|",
    ...(assetRows.length ? assetRows : ["| 0 | none | n/a | n/a | n/a | n/a | n/a | n/a | 0 | n/a |"]),
    "",
    "Manual boundary: this market report is research-only. It does not execute trades, clicks, orders, or game input.",
  ].filter((line): line is string => line !== null).join("\n");
}

function yesNo(value: boolean): string {
  return value ? "yes" : "no";
}

function markdownCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined || value === "" ? "n/a" : String(value);
  return text.replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
}

function truncateCell(value: string | null | undefined, maxLength = 160): string {
  if (!value) {
    return "n/a";
  }
  const compact = value.replace(/\s+/g, " ").trim();
  return compact.length > maxLength ? `${compact.slice(0, maxLength - 3)}...` : compact;
}

function maybeEx(value: number | null | undefined): string {
  return typeof value === "number" && Number.isFinite(value) ? ex(value) : "n/a";
}

function maybeCurrency(value: number | null | undefined, unit: string): string {
  return typeof value === "number" && Number.isFinite(value) ? `${value.toFixed(3)} ${unit}` : "n/a";
}

function maybePercent(value: number | null | undefined): string {
  return typeof value === "number" && Number.isFinite(value) ? percent(value) : "n/a";
}

function maybeNumber(value: number | null | undefined): string {
  return typeof value === "number" && Number.isFinite(value) ? String(value) : "n/a";
}

function databaseStatusLines(label: string, status: PublicDatabaseStatus): string[] {
  const latestRun = status.overview?.latestIngestionRun;
  return [
    "",
    `## ${label}`,
    `- configured: ${yesNo(status.configured)}`,
    `- connected: ${yesNo(status.connected)}`,
    `- migrations applied: ${status.migrationsApplied}`,
    `- migrations pending: ${status.migrationsPending}`,
    status.errorMessage ? `- status note: ${status.errorMessage}` : null,
    status.overview ? `- latest snapshot hour: ${status.overview.latestSnapshotHour ?? "unavailable"}` : null,
    status.overview ? `- market snapshots: ${status.overview.marketSnapshotRows ?? "unavailable"}` : null,
    status.overview ? `- exchange pairs: ${status.overview.exchangePairRows ?? "unavailable"}` : null,
    status.overview ? `- raw samples: ${status.overview.rawSampleRows ?? "unavailable"}` : null,
    status.overview ? `- source health rows: ${status.overview.sourceHealthRows ?? "unavailable"}` : null,
    status.overview ? `- strategy runs: ${status.overview.strategyRunRows ?? "unavailable"}` : null,
    status.overview ? `- strategies: ${status.overview.strategyRows ?? "unavailable"}` : null,
    status.overview ? `- quant signal runs: ${status.overview.quantSignalRunRows ?? "unavailable"}` : null,
    status.overview ? `- quant signals: ${status.overview.quantSignalRows ?? "unavailable"}` : null,
    status.overview ? `- backtest runs: ${status.overview.backtestRunRows ?? "unavailable"}` : null,
    status.overview ? `- backtest trades: ${status.overview.backtestTradeRows ?? "unavailable"}` : null,
    status.overview ? `- latest ingestion run: ${latestRun?.runId ?? "unavailable"}` : null,
    latestRun ? `- latest ingestion status: ${latestRun.status}` : null,
    latestRun ? `- latest ingestion errors: ${latestRun.errorMessages.length ? latestRun.errorMessages.join("; ") : "none"}` : null,
  ].filter((line): line is string => line !== null);
}

function syncStatusLines(label: string, sync: IngestionStatus["sync"]): string[] {
  if (!sync) {
    return [
      "",
      `## ${label}`,
      "- status: unavailable",
      "- notes: no local cache audit is available.",
    ];
  }
  return [
    "",
    `## ${label}`,
    `- status: ${sync.status}`,
    `- local latest snapshot hour: ${sync.localLatestSnapshotHour ?? "none"}`,
    `- warehouse latest snapshot hour: ${sync.remoteLatestSnapshotHour ?? "none"}`,
    `- latest snapshot delta minutes: ${sync.latestSnapshotDeltaMinutes ?? "unavailable"}`,
    `- latest snapshot hash matches: ${sync.latestSnapshotHashMatches === null ? "unavailable" : yesNo(sync.latestSnapshotHashMatches)}`,
    `- missing tables: ${sync.missingTables.length ? sync.missingTables.join(", ") : "none"}`,
    "",
    `### ${label} Action Items`,
    ...(sync.actionItems.length ? sync.actionItems.map((item) => `- ${item}`) : ["- none"]),
  ];
}

export function ingestionStatusMarkdown(status: IngestionStatus): string {
  const audit = status.cache.audit;
  const sourceRows = audit
    ? Object.entries(audit.sourceStatuses).map(([sourceId, sourceStatus]) => `| ${sourceId} | ${sourceStatus} |`)
    : [];
  const actionItems = [
    ...status.cache.freshness.actionItems,
    ...status.cron.actionItems,
    ...(status.syncTargets.remote?.actionItems ?? []),
    ...(status.syncTargets.local?.actionItems ?? []),
  ];
  const uniqueActionItems = [...new Set(actionItems)];

  return [
    "# Ingestion Status",
    "",
    `- ok: ${yesNo(status.ok)}`,
    `- manual only: ${yesNo(status.manualOnly)}`,
    `- cache available: ${yesNo(status.cache.available)}`,
    `- cache freshness: ${status.cache.freshness.status}`,
    `- cache age minutes: ${status.cache.ageMinutes ?? "unavailable"}`,
    `- freshness target minutes: ${status.cache.freshness.targetMaxAgeMinutes}`,
    `- stale by minutes: ${status.cache.freshness.staleByMinutes ?? "n/a"}`,
    audit ? `- refreshed at: ${audit.refreshedAt}` : "- refreshed at: unavailable",
    audit ? `- league: ${audit.league}` : null,
    audit ? `- realm: ${audit.realm}` : null,
    audit ? `- assets: ${audit.assets}` : null,
    audit ? `- market snapshots: ${audit.marketSnapshots}` : null,
    audit ? `- exchange pairs: ${audit.exchangePairs}` : null,
    audit ? `- item history rows: ${audit.itemHistory}` : null,
    audit ? `- daily market stats: ${audit.dailyMarketStats}` : null,
    audit ? `- raw samples: ${audit.rawSamples}` : null,
    audit ? `- source health rows: ${audit.sourceHealth}` : null,
    `- latest strategies: ${status.strategies.latestCount}`,
    `- backtest available: ${yesNo(status.backtest.available)}`,
    `- backtest trades: ${status.backtest.tradeCount}`,
    "",
    "## Cache Freshness",
    status.cache.freshness.summary,
    "",
    "## Deployment",
    `- provider: ${status.deployment.provider}`,
    `- environment: ${status.deployment.environment ?? "local"}`,
    `- url: ${status.deployment.url ?? "unavailable"}`,
    `- git ref: ${status.deployment.commitRef ?? "unavailable"}`,
    `- git commit sha: ${status.deployment.commitSha ?? "unavailable"}`,
    "",
    "## Cron Readiness",
    `- protected: ${yesNo(status.cron.protected)}`,
    `- production ready: ${yesNo(status.cron.productionReady)}`,
    `- schedule: ${status.cron.schedule}`,
    `- target schedule: ${status.cron.targetSchedule}`,
    `- schedule matches target: ${yesNo(status.cron.scheduleMatchesTarget)}`,
    `- missing requirements: ${status.cron.missingRequirements.length ? status.cron.missingRequirements.join(", ") : "none"}`,
    `- fallback: ${status.cron.fallbackScheduler.provider} ${status.cron.fallbackScheduler.schedule} via ${status.cron.fallbackScheduler.workflowPath}`,
    ...databaseStatusLines("Remote Warehouse", status.databaseTargets.remote),
    ...databaseStatusLines("Local Warehouse", status.databaseTargets.local),
    ...syncStatusLines("Remote Sync", status.syncTargets.remote),
    ...syncStatusLines("Local Sync", status.syncTargets.local),
    "",
    "## Source Status",
    "| source | status |",
    "|---|---|",
    ...(sourceRows.length ? sourceRows : ["| none | unavailable |"]),
    "",
    "## Action Items",
    ...(uniqueActionItems.length ? uniqueActionItems.map((item) => `- ${item}`) : ["- none"]),
    "",
    "## Next Commands",
    ...(status.commands.length ? status.commands.map((command) => `- ${command}`) : ["- none"]),
  ].filter((line): line is string => line !== null).join("\n");
}

function yesNoOrUnknown(value: boolean | null): string {
  if (value === null) {
    return "unavailable";
  }
  return value ? "yes" : "no";
}

function syncAuditLines(label: string, audit: SyncPullResult["audit"]): string[] {
  if (!audit) {
    return [];
  }
  const snapshotHours = audit.snapshotHours;
  return [
    "",
    `## ${label}`,
    `- refreshed at: ${audit.refreshedAt}`,
    `- assets: ${audit.assets}`,
    `- market snapshots: ${audit.marketSnapshots}`,
    `- exchange pairs: ${audit.exchangePairs}`,
    `- item history rows: ${audit.itemHistory}`,
    `- daily market stats: ${audit.dailyMarketStats}`,
    `- raw samples: ${audit.rawSamples}`,
    `- source health rows: ${audit.sourceHealth}`,
    `- snapshot hours: ${snapshotHours.length}`,
    `- first snapshot hour: ${snapshotHours[0] ?? "none"}`,
    `- latest snapshot hour: ${snapshotHours[snapshotHours.length - 1] ?? "none"}`,
    `- latest snapshot hash: ${audit.latestSnapshotHash ?? "none"}`,
  ];
}

export function syncPullMarkdown(result: SyncPullResult): string {
  const comparison = result.comparison;
  const localBefore = result.localBeforeAudit;
  const safetyRows = comparison
    ? [
        `| status | ${comparison.status} |`,
        `| recommended_action | ${comparison.recommendedAction} |`,
        `| recommended_write_mode | ${comparison.recommendedWriteMode ?? "none"} |`,
        `| wrote_local_cache | ${result.wrote ? "yes" : "no"} |`,
        result.writeMode ? `| actual_write_mode | ${result.writeMode} |` : null,
        `| latest_snapshot_delta_minutes | ${comparison.latestSnapshotDeltaMinutes ?? "unavailable"} |`,
        `| latest_snapshot_hash_matches | ${yesNoOrUnknown(comparison.latestSnapshotHashMatches)} |`,
      ].filter((line): line is string => line !== null)
    : [];
  const rowDeltaRows = comparison
    ? [
        `| market_snapshots | ${comparison.rowDeltas.marketSnapshots} | ${comparison.rowDeltaDirections.marketSnapshots} |`,
        `| exchange_pairs | ${comparison.rowDeltas.exchangePairs} | ${comparison.rowDeltaDirections.exchangePairs} |`,
        `| item_history | ${comparison.rowDeltas.itemHistory} | ${comparison.rowDeltaDirections.itemHistory} |`,
        `| daily_market_stats | ${comparison.rowDeltas.dailyMarketStats} | ${comparison.rowDeltaDirections.dailyMarketStats} |`,
        `| raw_samples | ${comparison.rowDeltas.rawSamples} | ${comparison.rowDeltaDirections.rawSamples} |`,
        `| source_health | ${comparison.rowDeltas.sourceHealth} | ${comparison.rowDeltaDirections.sourceHealth} |`,
      ]
    : [];

  return [
    "# Sync Pull",
    "",
    `- ok: ${result.ok ? "yes" : "no"}`,
    `- source: ${result.source}`,
    `- wrote local cache: ${result.wrote ? "yes" : "no"}`,
    result.writeMode ? `- write mode: ${result.writeMode}` : null,
    result.errorMessage ? `- error: ${result.errorMessage}` : null,
    result.comparisonErrorMessage ? `- comparison error: ${result.comparisonErrorMessage}` : null,
    result.actionItems?.length ? "" : null,
    result.actionItems?.length ? "## Action Items" : null,
    ...(result.actionItems ?? []).map((item) => `- ${item}`),
    result.commands?.length ? "" : null,
    result.commands?.length ? "## Next Commands" : null,
    ...(result.commands ?? []).map((command) => `- ${command}`),
    ...syncAuditLines("Local Cache Before Pull", localBefore),
    ...syncAuditLines("Pulled Cache Audit", result.audit),
    ...syncAuditLines("Merged Cache Audit", result.mergedAudit),
    comparison ? "" : null,
    comparison ? "## Write Safety" : null,
    comparison ? "| check | value |" : null,
    comparison ? "|---|---|" : null,
    ...safetyRows,
    comparison ? "" : null,
    comparison ? "## Snapshot Comparison" : null,
    comparison ? `- local latest snapshot hour: ${comparison.localLatestSnapshotHour ?? "none"}` : null,
    comparison ? `- pulled latest snapshot hour: ${comparison.pulledLatestSnapshotHour ?? "none"}` : null,
    comparison ? `- local latest snapshot hash: ${comparison.localLatestSnapshotHash ?? "none"}` : null,
    comparison ? `- pulled latest snapshot hash: ${comparison.pulledLatestSnapshotHash ?? "none"}` : null,
    comparison ? "" : null,
    comparison ? "## Row Deltas" : null,
    comparison ? "| row_set | pulled_minus_local | direction |" : null,
    comparison ? "|---|---:|---|" : null,
    ...rowDeltaRows,
    comparison ? "" : null,
    comparison ? "## Recommended Next Step" : null,
    comparison ? `- ${comparison.recommendation}` : null,
    comparison ? "" : null,
    comparison ? "## Comparison Notes" : null,
    ...(comparison ? comparison.notes.map((note) => `- ${note}`) : []),
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

export function strategiesMarkdown(strategies: Strategy[]): string {
  if (strategies.length === 0) {
    return "No strategy candidates passed the current filters.";
  }
  const familySummary = summarizeStrategyFamilies(strategies);
  const familyRows = familySummary.families.map((family) =>
    `| ${family.label} | ${family.strategyTypes.join(", ")} | ${family.candidateCount} | ${percent(family.netRoiMin)} | ${percent(family.medianNetRoi)} | ${percent(family.maxNetRoi)} | ${percent(family.falsePositiveProxy)} | ${ex(family.averageTotalWearEx)} | ${percent(family.averageSourceDisagreement)} | ${percent(family.averageSpreadPersistence)} | ${percent(family.averageFillProbability)} | ${score(family.averageLiquidityScore)} | ${score(family.averagePredictionScore)} | ${ex(family.volumeMinMedianEx)} | ${ex(family.maxRecommendedSizeMedianEx)} | ${family.recommendation} | ${family.benchmarkBaselines.join(", ") || "n/a"} | ${family.bestStrategyTitle ?? "n/a"} |`,
  );
  const familyResearchLines = familySummary.families.flatMap((family) => [
    `## ${family.label} Research Notes`,
    "",
    `- strategy types: ${family.strategyTypes.join(", ")}`,
    `- benchmark baseline: ${family.benchmarkBaselines.join(", ") || "n/a"}`,
    `- recommendation: ${family.recommendation}`,
    `- reason: ${family.reason}`,
    `- source disagreement profile: ${family.sourceDisagreementProfile}`,
    `- spread persistence profile: ${family.spreadPersistenceProfile}`,
    `- liquidity profile: ${family.liquidityProfile}`,
    `- fill risk profile: ${family.fillRiskProfile}`,
    "- hypotheses:",
    ...family.hypotheses.map((hypothesis) => `  - ${hypothesis}`),
    "- expected edges:",
    ...family.expectedEdges.map((edge) => `  - ${edge}`),
    "",
  ]);
  const rows = strategies.map((strategy, index) =>
    `| ${index + 1} | ${strategy.type} | ${strategy.familyLabel} | ${strategy.title} | ${percent(strategy.netRoi)} | ${percent(strategy.sourceDisagreement)} | ${percent(strategy.spreadPersistence)} | ${strategy.routeIdealGrossRoi === undefined ? "n/a" : percent(strategy.routeIdealGrossRoi)} | ${strategy.routeRealizedGrossRoi === undefined ? "n/a" : percent(strategy.routeRealizedGrossRoi)} | ${strategy.routeRoundingRoiDrag === undefined ? "n/a" : percent(strategy.routeRoundingRoiDrag)} | ${strategy.routeEvaluatedSizeCount ?? "n/a"} | ${strategy.routeSelectedSizeEx === undefined ? "n/a" : ex(strategy.routeSelectedSizeEx)} | ${strategy.routeSizingNetRoiMin === undefined ? "n/a" : percent(strategy.routeSizingNetRoiMin)} | ${strategy.routeSizingNetRoiMax === undefined ? "n/a" : percent(strategy.routeSizingNetRoiMax)} | ${ex(strategy.netProfitEx)} | ${ex(strategy.volumeMinEx)} | ${ex(strategy.maxRecommendedSizeEx)} | ${ex(strategy.roundingLossEx)} | ${score(strategy.predictionScore)} | ${strategy.riskLevel} | ${strategy.freshnessMinutes} |`,
  );
  const detailLines = strategies.flatMap((strategy, index) => {
    const stepRows = strategy.steps.map((step, stepIndex) =>
      `| ${stepIndex + 1} | ${step.action} | ${step.assetName} | ${step.assetIconUrl ?? "n/a"} | ${step.outputAssetName ?? "n/a"} | ${step.outputAssetIconUrl ?? "n/a"} | ${step.quantity} | ${step.expectedOutputQuantity ?? "n/a"} | ${step.dustQuantity ?? 0} | ${ex(step.dustEx ?? 0)} | ${step.priceEx ? ex(step.priceEx) : "n/a"} | ${step.notes} |`,
    );
    const sourceRows = strategy.sourceRefs.map((ref) =>
      `| ${ref.sourceId} | ${ref.assetName ?? ref.assetId ?? "rule"} | ${ref.category ?? "n/a"} | ${ref.iconUrl ?? "n/a"} | ${ref.capturedAt} | ${ref.priceField} | ${ref.priceEx ? ex(ref.priceEx) : "n/a"} |`,
    );

    return [
      "",
      `## ${index + 1}. ${strategy.title}`,
      "",
      `- id: ${strategy.id}`,
      `- type: ${strategy.type}`,
      `- family label: ${strategy.familyLabel}`,
      `- risk: ${strategy.riskLevel}`,
      `- gross ROI: ${percent(strategy.grossRoi)}`,
      `- source disagreement: ${percent(strategy.sourceDisagreement)}`,
      `- spread persistence: ${percent(strategy.spreadPersistence)}`,
      `- route ideal gross ROI: ${strategy.routeIdealGrossRoi === undefined ? "n/a" : percent(strategy.routeIdealGrossRoi)}`,
      `- route realized gross ROI: ${strategy.routeRealizedGrossRoi === undefined ? "n/a" : percent(strategy.routeRealizedGrossRoi)}`,
      `- route rounding ROI drag: ${strategy.routeRoundingRoiDrag === undefined ? "n/a" : percent(strategy.routeRoundingRoiDrag)}`,
      `- route evaluated size count: ${strategy.routeEvaluatedSizeCount ?? "n/a"}`,
      `- route selected size: ${strategy.routeSelectedSizeEx === undefined ? "n/a" : ex(strategy.routeSelectedSizeEx)}`,
      `- route sizing net ROI range: ${strategy.routeSizingNetRoiMin === undefined || strategy.routeSizingNetRoiMax === undefined ? "n/a" : `${percent(strategy.routeSizingNetRoiMin)} to ${percent(strategy.routeSizingNetRoiMax)}`}`,
      `- net ROI: ${percent(strategy.netRoi)}`,
      `- expected next-hour net ROI: ${percent(strategy.expectedNetRoiNext1h)}`,
      `- fill probability: ${percent(strategy.fillProbabilityEstimate)}`,
      `- capital required: ${ex(strategy.capitalRequiredEx)}`,
      `- capacity floor: ${ex(strategy.volumeMinEx)}`,
      `- max recommended size: ${ex(strategy.maxRecommendedSizeEx)}`,
      `- rounding loss: ${ex(strategy.roundingLossEx)}`,
      `- total wear: ${ex(strategy.wear.totalWearEx)} (gold ${strategy.wear.goldCost}, slippage ${ex(strategy.wear.slippageWearEx)}, stale ${ex(strategy.wear.staleDataWearEx)}, source ${ex(strategy.wear.sourceDisagreementWearEx)}, volatility ${ex(strategy.wear.volatilityWearEx)})`,
      "",
      "### Manual Playbook",
      ...(strategy.manualExecution.length ? strategy.manualExecution.map((item, itemIndex) => `${itemIndex + 1}. ${item}`) : ["- none"]),
      "",
      "### Route Steps",
      "",
      "| step | action | asset | asset_icon | output_asset | output_icon | input_qty | output_qty | dust_qty | dust_value | price | notes |",
      "|---:|---|---|---|---|---|---:|---:|---:|---:|---:|---|",
      ...stepRows,
      "",
      "### Risk Reasons",
      ...(strategy.riskReasons.length ? strategy.riskReasons.map((item) => `- ${item}`) : ["- none"]),
      "",
      "### Abort Conditions",
      ...(strategy.rejectConditions.length ? strategy.rejectConditions.map((item) => `- ${item}`) : ["- none"]),
      "",
      "### Source References",
      "",
      "| source | asset | category | icon | captured_at | field | price |",
      "|---|---|---|---|---|---|---:|",
      ...(sourceRows.length ? sourceRows : ["| none | n/a | n/a | n/a | n/a | n/a | n/a |"]),
    ];
  });

  return [
    "# Family Comparison",
    "",
    `- total candidates: ${familySummary.totalCandidates}`,
    `- baseline candidates: ${familySummary.baselineCandidateCount}`,
    `- experimental candidates: ${familySummary.experimentalCandidateCount}`,
    `- experimental share: ${percent(familySummary.experimentalShare)}`,
    "",
    "| family | strategy_types | candidates | min_net_roi | median_net_roi | max_net_roi | false_positive_proxy | avg_wear | avg_source_disagreement | avg_spread_persistence | avg_fill | avg_liquidity | avg_prediction | median_capacity_floor | median_suggested_size | recommendation | benchmark_baseline | best_candidate |",
    "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---|---|",
    ...familyRows,
    "",
    "# Research Benchmark Notes",
    "",
    ...familyResearchLines,
    "",
    "| rank | type | family | route | net_roi | source_disagreement | spread_persistence | route_ideal_gross_roi | route_realized_gross_roi | route_rounding_roi_drag | route_size_count | route_selected_size | route_size_net_roi_min | route_size_net_roi_max | net_profit | volume_min | max_size | rounding_loss | prediction | risk | freshness_min |",
    "|---:|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---:|",
    ...rows,
    "",
    "# Execution Playbooks",
    ...detailLines,
    "",
    "Manual boundary: these are dry-run suggestions only. They do not execute trades, clicks, orders, or game input.",
  ].join("\n");
}

export function strategyDetailMarkdown(
  strategy: Strategy,
  options: {
    generatedAt: string;
    nextValidationTarget: string;
    benchmarkFamily?: StrategyBenchmarkReport["families"][number] | null;
  },
): string {
  const benchmark = options.benchmarkFamily;
  const gate = benchmark?.promotionGate ?? null;
  const gateRows = benchmark && gate
    ? [
        `| benchmark_baseline | ${benchmark.benchmarkBaseline ?? "n/a"} |`,
        `| median_roi_gate | ${gate.medianRoiPass ? "pass" : "fail"} / ${percent(gate.minimumMedianNetRoi)} |`,
        `| liquidity_gate | ${gate.liquidityPass ? "pass" : "fail"} / ${score(gate.minimumAverageLiquidityScore)} |`,
        `| fill_gate | ${gate.fillPass ? "pass" : "fail"} / ${percent(gate.minimumAverageFillProbability)} |`,
        `| risk_gate | ${gate.highRiskPass ? "pass" : "fail"} / max ${percent(gate.maximumHighRiskShare)} |`,
        `| false_positive_proxy | ${percent(benchmark.falsePositiveProxy)} |`,
        `| median_roi_ratio | ${percent(gate.medianNetRoiRatio)} |`,
      ]
    : [];
  return [
    `# Strategy Detail: ${strategy.title}`,
    "",
    `- id: ${strategy.id}`,
    `- generated at: ${options.generatedAt}`,
    `- next validation target: ${options.nextValidationTarget}`,
    `- type: ${strategy.type}`,
    `- family label: ${strategy.familyLabel}`,
    `- risk: ${strategy.riskLevel}`,
    `- gross ROI: ${percent(strategy.grossRoi)}`,
    `- source disagreement: ${percent(strategy.sourceDisagreement)}`,
    `- spread persistence: ${percent(strategy.spreadPersistence)}`,
    `- route ideal gross ROI: ${strategy.routeIdealGrossRoi === undefined ? "n/a" : percent(strategy.routeIdealGrossRoi)}`,
    `- route realized gross ROI: ${strategy.routeRealizedGrossRoi === undefined ? "n/a" : percent(strategy.routeRealizedGrossRoi)}`,
    `- route rounding ROI drag: ${strategy.routeRoundingRoiDrag === undefined ? "n/a" : percent(strategy.routeRoundingRoiDrag)}`,
    `- route evaluated size count: ${strategy.routeEvaluatedSizeCount ?? "n/a"}`,
    `- route selected size: ${strategy.routeSelectedSizeEx === undefined ? "n/a" : ex(strategy.routeSelectedSizeEx)}`,
    `- route sizing net ROI range: ${strategy.routeSizingNetRoiMin === undefined || strategy.routeSizingNetRoiMax === undefined ? "n/a" : `${percent(strategy.routeSizingNetRoiMin)} to ${percent(strategy.routeSizingNetRoiMax)}`}`,
    `- net ROI: ${percent(strategy.netRoi)}`,
    `- net profit: ${ex(strategy.netProfitEx)}`,
    `- max recommended size: ${ex(strategy.maxRecommendedSizeEx)}`,
    `- fill probability: ${percent(strategy.fillProbabilityEstimate)}`,
    "",
    "## Strategy Evidence",
    "",
    strategiesMarkdown([strategy]),
    "",
    "## Benchmark Family",
    benchmark
      ? `- ${benchmark.type}: ${benchmark.recommendation} (${benchmark.label})`
      : "- unavailable",
    benchmark ? `- candidates: ${benchmark.candidateCount}` : null,
    benchmark ? `- median ROI: ${percent(benchmark.netRoiMedian)}` : null,
    benchmark ? `- false-positive proxy: ${percent(benchmark.falsePositiveProxy)}` : null,
    benchmark ? `- average source disagreement: ${percent(benchmark.averageSourceDisagreement)}` : null,
    benchmark ? `- average spread persistence: ${percent(benchmark.averageSpreadPersistence)}` : null,
    benchmark ? `- source disagreement profile: ${benchmark.sourceDisagreementProfile}` : null,
    benchmark ? `- spread persistence profile: ${benchmark.spreadPersistenceProfile}` : null,
    benchmark ? `- gate failures: ${benchmark.promotionGate.failures.join(", ") || "none"}` : null,
    benchmark ? `- drawdown evidence: ${benchmark.drawdownEvidence.status}` : null,
    benchmark ? `- persistence evidence: ${benchmark.persistenceEvidence.status}` : null,
    benchmark ? "" : null,
    benchmark ? "### Promotion Gate Audit" : null,
    benchmark ? "" : null,
    benchmark ? "| gate | status_or_threshold |" : null,
    benchmark ? "|---|---|" : null,
    ...gateRows,
    "",
    "Manual boundary: this strategy detail is research-only. It does not execute trades, clicks, orders, or game input.",
  ].filter((line): line is string => line !== null).join("\n");
}

export function assetHistoryMarkdown(asset: AssetResearch): string {
  const hourlyRows = asset.history.map((point) =>
    `| ${markdownCell(point.time)} | ${ex(point.priceEx)} | ${maybeNumber(point.quantity)} |`,
  );
  const dailyRows = asset.dailyOhlcHistory.map((point) =>
    `| ${markdownCell(point.day)} | ${ex(point.openEx)} | ${ex(point.highEx)} | ${ex(point.lowEx)} | ${ex(point.closeEx)} | ${point.volume} |`,
  );
  const volumeRows = asset.volumeHistory.map((point) =>
    `| ${markdownCell(point.time)} | ${point.volume} |`,
  );

  return [
    `# Asset History: ${asset.assetName}`,
    "",
    `- asset key: ${asset.assetKey}`,
    `- category: ${asset.category}`,
    `- latest captured: ${asset.latestCapturedAt}`,
    `- hourly points: ${asset.history.length}`,
    `- daily OHLC bars: ${asset.dailyOhlcHistory.length}`,
    `- volume points: ${asset.volumeHistory.length}`,
    "",
    "## Hourly Price",
    "",
    "| time | price_ex | quantity |",
    "|---|---:|---:|",
    ...(hourlyRows.length ? hourlyRows : ["| none | n/a | n/a |"]),
    "",
    "## Daily OHLC",
    "",
    "| day | open | high | low | close | volume |",
    "|---|---:|---:|---:|---:|---:|",
    ...(dailyRows.length ? dailyRows : ["| none | n/a | n/a | n/a | n/a | n/a |"]),
    "",
    "## Volume",
    "",
    "| time | volume |",
    "|---|---:|",
    ...(volumeRows.length ? volumeRows : ["| none | n/a |"]),
    "",
    "Manual boundary: this history report is research-only. It does not execute trades, clicks, orders, or game input.",
  ].join("\n");
}

export function assetResearchMarkdown(asset: AssetResearch): string {
  const sourceRows = asset.sourceComparisons.map((source) =>
    `| ${markdownCell(source.sourceId)} | ${markdownCell(source.assetId)} | ${markdownCell(source.capturedAt)} | ${maybeEx(source.priceEx)} | ${maybeCurrency(source.priceDiv, "Div")} | ${maybeCurrency(source.priceChaos, "Chaos")} | ${maybeNumber(source.volume24h)} | ${maybePercent(source.confidence)} |`,
  );
  const spreadRows = (["ex", "div", "chaos"] as const).map((unit) => {
    const spread = asset.sourceSpreads[unit];
    if (!spread) {
      return `| ${unit} | n/a | 0/${asset.sourceCount} | n/a | n/a | n/a | n/a |`;
    }
    return `| ${unit} | ${markdownCell(spread.label)} | ${spread.availableSources}/${spread.totalSources} | ${markdownCell(spread.low.sourceId)} ${spread.low.value} | ${markdownCell(spread.high.sourceId)} ${spread.high.value} | ${spread.delta} | ${percent(spread.percent)} |`;
  });
  const signalRows = asset.quantSignals.map((signal, index) =>
    `| ${index + 1} | ${markdownCell(signal.family)} | ${markdownCell(signal.label)} | ${score(signal.score)} | ${percent(signal.confidence)} | ${markdownCell(signal.horizon)} | ${markdownCell(signal.reasons[0] ?? "")} |`,
  );
  const ohlcRows = asset.dailyOhlcHistory.map((point) =>
    `| ${point.day} | ${ex(point.openEx)} | ${ex(point.highEx)} | ${ex(point.lowEx)} | ${ex(point.closeEx)} | ${point.volume} |`,
  );
  const volumeRows = asset.volumeHistory.slice(-12).map((point) =>
    `| ${markdownCell(point.time)} | ${point.volume} |`,
  );
  const strategyRows = asset.relatedStrategies.map((strategy, index) =>
    `| ${index + 1} | ${markdownCell(strategy.type)} | ${markdownCell(strategy.title)} | ${percent(strategy.netRoi)} | ${ex(strategy.netProfitEx)} | ${markdownCell(strategy.riskLevel)} | ${score(strategy.predictionScore)} |`,
  );
  const rawRows = asset.rawSourceRefs.map((ref) =>
    `| ${markdownCell(ref.sourceId)} | ${markdownCell(ref.capturedAt)} | ${markdownCell(ref.statusCode)} | ${markdownCell(ref.endpoint)} | ${markdownCell(truncateCell(ref.excerpt))} |`,
  );

  return [
    `# Asset Research: ${asset.assetName}`,
    "",
    `- asset key: ${asset.assetKey}`,
    `- category: ${asset.category}`,
    `- latest captured: ${asset.latestCapturedAt}`,
    `- source count: ${asset.sourceCount}`,
    `- price Ex: ${ex(asset.priceEx)}`,
    `- price Div: ${maybeCurrency(asset.priceDiv, "Div")}`,
    `- price Chaos: ${maybeCurrency(asset.priceChaos, "Chaos")}`,
    `- volume 24h: ${maybeNumber(asset.volume24h)}`,
    `- confidence: ${percent(asset.confidence)}`,
    `- quant signals: ${asset.quantSignals.length}`,
    `- related strategies: ${asset.relatedStrategies.length}`,
    `- raw source refs: ${asset.rawSourceRefs.length}`,
    "",
    "## Source Comparison",
    "",
    "| source | asset_id | captured_at | price_ex | price_div | price_chaos | volume_24h | confidence |",
    "|---|---|---|---:|---:|---:|---:|---:|",
    ...(sourceRows.length ? sourceRows : ["| none | n/a | n/a | n/a | n/a | n/a | n/a | n/a |"]),
    "",
    "## Source Spreads",
    "",
    "| unit | label | sources | low | high | delta | spread_pct |",
    "|---|---|---:|---|---|---:|---:|",
    ...spreadRows,
    "",
    "## Quant Signals",
    "",
    "| rank | family | label | score | confidence | horizon | primary reason |",
    "|---:|---|---|---:|---:|---|---|",
    ...(signalRows.length ? signalRows : ["| 0 | none | n/a | 0.0 | 0.0% | n/a | n/a |"]),
    "",
    "## Daily OHLC",
    "",
    "| day | open | high | low | close | volume |",
    "|---|---:|---:|---:|---:|---:|",
    ...(ohlcRows.length ? ohlcRows : ["| none | n/a | n/a | n/a | n/a | n/a |"]),
    "",
    "## Recent Volume Points",
    "",
    "| time | volume |",
    "|---|---:|",
    ...(volumeRows.length ? volumeRows : ["| none | n/a |"]),
    "",
    "## Related Strategies",
    "",
    "| rank | type | title | net_roi | net_profit | risk | prediction |",
    "|---:|---|---|---:|---:|---|---:|",
    ...(strategyRows.length ? strategyRows : ["| 0 | none | n/a | n/a | n/a | n/a | n/a |"]),
    "",
    "## Raw Source References",
    "",
    "| source | captured_at | status | endpoint | excerpt |",
    "|---|---|---:|---|---|",
    ...(rawRows.length ? rawRows : ["| none | n/a | n/a | n/a | n/a |"]),
    "",
    "Manual boundary: this report is research-only. It does not execute trades, clicks, orders, or game input.",
  ].join("\n");
}

function assetNotFoundMarkdown(title: string, id: string): string {
  return [
    `# ${title}`,
    "",
    "- ok: no",
    "- error: asset_not_found",
    `- asset id: ${markdownCell(id)}`,
    "",
    "## Notes",
    "- The asset id is not present in the current market browser state.",
    "- It may have disappeared from the source feed, changed source id, or been filtered out by the latest refresh.",
    "",
    "Manual boundary: this report is research-only. It does not execute trades, clicks, orders, or game input.",
  ].join("\n");
}

export function assetResearchNotFoundMarkdown(id: string): string {
  return assetNotFoundMarkdown("Asset Research", id);
}

export function assetHistoryNotFoundMarkdown(id: string): string {
  return assetNotFoundMarkdown("Asset History", id);
}

export function routeGraphAuditMarkdown(audit: ExchangeGraphAudit, guide: ExchangeGraphAuditGuide): string {
  const guideRows = guide.items.map((item) =>
    `| ${item.label} | ${item.value} | ${item.meaning} | ${item.action} |`,
  );
  const droppedRows = audit.droppedEdges.map((edge) =>
    `| ${edge.reason} | ${edge.key} | ${ex(edge.capacity)} | ${percent(edge.confidence)} |`,
  );
  return [
    "# Route Graph Audit",
    "",
    `- pressure: ${guide.pressure}`,
    `- retention: ${percent(guide.retentionPct / 100)} (${audit.retainedEdges}/${audit.eligibleEdges})`,
    `- input edges: ${audit.inputEdges}`,
    `- maxEdges: ${audit.maxEdges} (${audit.maxEdgesDropped} drops)`,
    `- maxOutgoing: ${audit.maxOutgoing} (${audit.maxOutgoingDropped} drops)`,
    `- duplicate directed edges: ${audit.duplicateDirectedEdges}`,
    `- invalid / low confidence: ${audit.invalidRateEdges} / ${audit.lowConfidenceEdges}`,
    "",
    guide.summary,
    "",
    "## How To Read It",
    "",
    "| metric | value | meaning | action |",
    "|---|---:|---|---|",
    ...guideRows,
    "",
    "## Representative Drops",
    "",
    "| reason | edge | capacity | confidence |",
    "|---|---|---:|---:|",
    ...(droppedRows.length ? droppedRows : ["| none | n/a | 0.00 Ex | 0.0% |"]),
  ].join("\n");
}

export function backtestMarkdown(result: BacktestResult): string {
  const typeRows = Object.entries(result.byType).map(([type, stats]) =>
    `| ${type} | ${stats.count} | ${percent(stats.netRoi)} | ${percent(stats.winRate)} |`,
  );
  const failureRows = Object.entries(result.failureReasons).map(([reason, count]) => `| ${reason} | ${count} |`);
  return [
    "# Backtest Summary",
    "",
    `Backtest ${result.from} -> ${result.to}`,
    "",
    ...(result.equityCurve.length < 2 ? ["No historical strategy snapshots available; performance cannot be evaluated.", ""] : []),
    `- total net ROI: ${percent(result.totalNetRoi)}`,
    `- average net ROI: ${percent(result.averageNetRoi)}`,
    `- median net ROI: ${percent(result.medianNetRoi)}`,
    `- win rate: ${percent(result.winRate)}`,
    `- false-positive proxy: ${percent(result.falsePositiveRateProxy)}`,
    `- max drawdown: ${percent(result.maxDrawdown)}`,
    `- capital utilization: ${percent(result.capitalUtilization)}`,
    `- gold consumed: ${result.goldConsumed}`,
    `- strategies generated: ${result.strategiesGenerated}`,
    `- strategies rejected by filters: ${result.strategiesRejected}`,
    "",
    "## By Strategy Type",
    "",
    "| type | trades | net ROI | win rate |",
    "|---|---:|---:|---:|",
    ...typeRows,
    "",
    "## Failure Reasons",
    "",
    "| reason | count |",
    "|---|---:|",
    ...(failureRows.length ? failureRows : ["| none | 0 |"]),
  ].join("\n");
}

export type BacktestReplayParameters = {
  from?: string;
  to?: string;
  league?: string;
  capitalEx: number;
  scanTop: number;
  minRoi: number;
  minLiquidity: number;
  maxTradesPerWindow: number;
  maxTradesPerType: number;
};

export function backtestReplayMarkdown(result: BacktestResult, parameters: BacktestReplayParameters): string {
  return [
    "# Backtest Parameters",
    "",
    `- from: ${result.from}`,
    `- to: ${result.to}`,
    `- league: ${result.league}`,
    `- capital: ${parameters.capitalEx} Ex`,
    `- scan top: ${parameters.scanTop}`,
    `- min ROI: ${(parameters.minRoi * 100).toFixed(2)}%`,
    `- min liquidity: ${parameters.minLiquidity}`,
    `- max trades per window: ${parameters.maxTradesPerWindow}`,
    `- max trades per type: ${parameters.maxTradesPerType}`,
    "",
    backtestMarkdown(result),
  ].join("\n");
}

export function backtestRunParameterSummary(parameters: Record<string, unknown> | null): string {
  if (!parameters) {
    return "n/a";
  }
  const entries = [
    ["capital", parameters.capitalEx],
    ["scanTop", parameters.scanTop],
    ["minRoi", parameters.minRoi],
    ["minLiquidity", parameters.minLiquidity],
    ["maxTrades", parameters.maxTradesPerWindow],
    ["maxPerType", parameters.maxTradesPerType],
    ["category", parameters.category],
    ["family", parameters.family],
    ["label", parameters.label],
    ["preset", parameters.preset],
    ["top", parameters.top],
    ["horizonHours", parameters.horizonHours],
    ["maxWindows", parameters.maxWindows],
  ].filter(([, value]) => value !== undefined && value !== null);
  return entries.length ? entries.map(([key, value]) => `${key}=${value}`).join(", ") : "n/a";
}

function quantDetailGroupRows(rows: BacktestRunQuantDetailGroup[]): string[] {
  return rows.map((row) => [
    markdownCell(row.group),
    row.count,
    percent(row.winRate),
    percent(row.averageReturn),
    percent(row.medianReturn),
    percent(row.falsePositiveRateProxy),
    percent(row.liquidityImpactProxy),
  ].join(" | "));
}

export function backtestRunHistoryMarkdown(report: BacktestRunHistoryReport): string {
  const rows = report.runs.map((run) =>
    [
      markdownCell(run.runId),
      run.runType,
      markdownCell(run.generatedAt),
      markdownCell(run.league),
      markdownCell(run.realm),
      markdownCell(run.from),
      markdownCell(run.to),
      run.tradeCount,
      run.capitalEx === null ? "n/a" : ex(run.capitalEx),
      run.totalNetRoi === null ? "n/a" : percent(run.totalNetRoi),
      run.winRate === null ? "n/a" : percent(run.winRate),
      run.maxDrawdown === null ? "n/a" : percent(run.maxDrawdown),
      markdownCell(backtestRunParameterSummary(run.parameters)),
    ].join(" | "),
  );
  return [
    "# Backtest Run History",
    "",
    `- generated at: ${report.generatedAt}`,
    `- target: ${report.target}`,
    `- configured: ${yesNo(report.configured)}`,
    `- skipped: ${yesNo(report.skipped)}`,
    report.reason ? `- reason: ${report.reason}` : null,
    `- limit: ${report.limit}`,
    report.runId ? `- run id: ${report.runId}` : null,
    report.runType ? `- run type: ${report.runType}` : null,
    `- runs: ${report.runs.length}`,
    "",
    "| run id | type | generated at | league | realm | from | to | trades | capital | total net ROI | win rate | max drawdown | parameters |",
    "|---|---|---|---|---|---|---|---:|---:|---:|---:|---:|---|",
    ...(rows.length ? rows.map((row) => `| ${row} |`) : ["| none | n/a | n/a | n/a | n/a | n/a | n/a | 0 | n/a | n/a | n/a | n/a | n/a |"]),
    "",
    "Manual boundary: this report reads stored research evidence only. It does not execute trades, clicks, orders, or game input.",
  ].filter((line): line is string => line !== null).join("\n");
}

export function backtestRunDetailMarkdown(report: BacktestRunDetailReport): string {
  const summary = report.summary;
  const quantSummary = report.quantSummary;
  const quantSummaryLines = quantSummary ? [
    "## Quant Detail Summary",
    "",
    `- trades analyzed: ${quantSummary.tradesAnalyzed}`,
    "",
    "### By Family",
    "",
    "| family | count | win rate | average return | median return | false-positive proxy | liquidity impact |",
    "|---|---:|---:|---:|---:|---:|---:|",
    ...quantDetailGroupRows(quantSummary.byFamily).map((row) => `| ${row} |`),
    "",
    "### By Label",
    "",
    "| label | count | win rate | average return | median return | false-positive proxy | liquidity impact |",
    "|---|---:|---:|---:|---:|---:|---:|",
    ...quantDetailGroupRows(quantSummary.byLabel).map((row) => `| ${row} |`),
    "",
    "### By Category",
    "",
    "| category | count | win rate | average return | median return | false-positive proxy | liquidity impact |",
    "|---|---:|---:|---:|---:|---:|---:|",
    ...quantDetailGroupRows(quantSummary.byCategory).map((row) => `| ${row} |`),
    "",
  ] : [];
  const tradeRows = report.trades.map((trade) => {
    const payloadStrategyId = typeof trade.payload?.strategyId === "string" || typeof trade.payload?.strategyId === "number"
      ? trade.payload.strategyId
      : null;
    return [
      trade.tradeIndex,
      markdownCell(trade.strategyId),
      markdownCell(trade.openedAt),
      markdownCell(trade.closedAt),
      trade.netRoi === null ? "n/a" : percent(trade.netRoi),
      markdownCell(payloadStrategyId),
    ].join(" | ");
  });
  return [
    "# Backtest Run Detail",
    "",
    `- generated at: ${report.generatedAt}`,
    `- target: ${report.target}`,
    `- configured: ${yesNo(report.configured)}`,
    `- skipped: ${yesNo(report.skipped)}`,
    `- found: ${yesNo(report.found)}`,
    report.reason ? `- reason: ${report.reason}` : null,
    `- run id: ${report.runId || "n/a"}`,
    `- trade limit: ${report.tradeLimit}`,
    report.filters?.family ? `- family filter: ${report.filters.family}` : null,
    report.filters?.label ? `- label filter: ${report.filters.label}` : null,
    report.filters?.preset ? `- preset filter: ${report.filters.preset}` : null,
    report.filters?.category ? `- category filter: ${report.filters.category}` : null,
    `- truncated: ${yesNo(report.truncated)}`,
    `- trades: ${report.trades.length}`,
    "",
    "## Summary",
    "",
    "| type | league | realm | from | to | capital | total net ROI | win rate | max drawdown | stored trades |",
    "|---|---|---|---|---|---:|---:|---:|---:|---:|",
    summary
      ? `| ${summary.runType} | ${markdownCell(summary.league)} | ${markdownCell(summary.realm)} | ${markdownCell(summary.from)} | ${markdownCell(summary.to)} | ${summary.capitalEx === null ? "n/a" : ex(summary.capitalEx)} | ${summary.totalNetRoi === null ? "n/a" : percent(summary.totalNetRoi)} | ${summary.winRate === null ? "n/a" : percent(summary.winRate)} | ${summary.maxDrawdown === null ? "n/a" : percent(summary.maxDrawdown)} | ${summary.tradeCount} |`
      : "| n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | 0 |",
    "",
    ...quantSummaryLines,
    "## Trades",
    "",
    "| index | strategy id | opened at | closed at | net ROI | payload strategy id |",
    "|---:|---|---|---|---:|---|",
    ...(tradeRows.length ? tradeRows.map((row) => `| ${row} |`) : ["| 0 | n/a | n/a | n/a | n/a | n/a |"]),
    "",
    "Manual boundary: this report reads stored research evidence only. It does not execute trades, clicks, orders, or game input.",
  ].filter((line): line is string => line !== null).join("\n");
}

export function strategyBenchmarkMarkdown(report: StrategyBenchmarkReport): string {
  const drawdownCell = (family: StrategyBenchmarkReport["families"][number]) => {
    const evidence = family.drawdownEvidence;
    if (evidence.status === "backtested") {
      return `${evidence.status} ${percent(evidence.maxDrawdown ?? 0)} (${evidence.tradeCount} trades)`;
    }
    return evidence.status;
  };
  const rows = report.families.map((family) =>
    [
      family.type,
      family.label,
      family.candidateCount,
      percent(family.netRoiMedian),
      percent(family.netRoiMax),
      ex(family.averageTotalWearEx),
      percent(family.averageSourceDisagreement),
      percent(family.averageSpreadPersistence),
      family.routeEvaluatedSizeCountMedian,
      ex(family.routeSelectedSizeMedianEx),
      `${percent(family.routeSizingNetRoiMin)} to ${percent(family.routeSizingNetRoiMax)}`,
      score(family.averageLiquidityScore),
      percent(family.averageFillProbability),
      percent(family.falsePositiveProxy),
      family.promotionGate.failures.join("; ") || "none",
      drawdownCell(family),
      `${family.persistenceEvidence.status} (${family.persistenceEvidence.observedWindows}/${family.persistenceEvidence.requiredWindows})`,
      family.recommendation,
    ].join(" | "),
  );
  return [
    "# Strategy Benchmark",
    "",
    `- generated at: ${report.generatedAt}`,
    `- league: ${report.league}`,
    `- baseline: ${report.benchmarkBaseline}`,
    `- total candidates: ${report.totalCandidates}`,
    "",
    "| type | label | candidates | median ROI | max ROI | avg wear | avg source disagreement | avg spread persistence | size candidates | selected size | sizing ROI range | liquidity | fill | false-positive proxy | gate failures | drawdown | persistence | recommendation |",
    "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---|---|---|",
    ...rows.map((row) => `| ${row} |`),
    "",
    "## Research Notes",
    ...report.families.map((family) =>
      `- ${family.type}: ${family.reason} Hypothesis: ${family.hypothesis} Expected edge: ${family.expectedEdge} Sizing: ${family.routeSizingProfile} Source disagreement: ${family.sourceDisagreementProfile} Spread persistence: ${family.spreadPersistenceProfile} Liquidity: ${family.liquidityProfile} Fill: ${family.fillRiskProfile} Drawdown: ${family.drawdownEvidence.reason} Persistence: ${family.persistenceEvidence.reason}`,
    ),
    "",
    ...report.notes.map((note) => `- ${note}`),
  ].join("\n");
}

function quantSignalFilterValue(value: string | number | null | undefined): string {
  return value === null || value === undefined || value === "" ? "all" : String(value);
}

export function quantSignalMarkdown(report: QuantSignalReport, context?: QuantSignalExportContext): string {
  const rows = report.signals.map((signal, index) =>
    `| ${index + 1} | ${signal.assetName} | ${signal.family} | ${signal.label} | ${score(signal.score)} | ${percent(signal.confidence)} | ${signal.reasons[0] ?? ""} |`,
  );
  const filterLines = context ? [
    `- filter category: ${quantSignalFilterValue(context.category)}`,
    `- filter family: ${quantSignalFilterValue(context.family)}`,
    `- filter label: ${quantSignalFilterValue(context.label)}`,
    `- filter preset: ${quantSignalFilterValue(context.preset)}`,
    `- filter top: ${quantSignalFilterValue(context.top)}`,
  ] : [];
  return [
    "# Quant Signals",
    "",
    `- generated at: ${report.generatedAt}`,
    `- league: ${report.league}`,
    `- signals: ${report.signals.length}`,
    ...filterLines,
    "",
    "| rank | asset | family | label | score | confidence | primary reason |",
    "|---:|---|---|---|---:|---:|---|",
    ...rows,
    "",
    ...report.notes.map((note) => `- ${note}`),
  ].join("\n");
}

export function quantBacktestMarkdown(report: QuantSignalBacktestReport, context?: QuantBacktestExportContext): string {
  const groupRow = ([group, stats]: [string, QuantSignalBacktestStats]) =>
    `| ${group} | ${stats.count} | ${percent(stats.winRate)} | ${percent(stats.averageReturn)} | ${percent(stats.medianReturn)} | ${percent(stats.falsePositiveRateProxy)} | ${percent(stats.liquidityImpactProxy)} |`;
  const familyRows = Object.entries(report.byFamily).map(([family, stats]) =>
    groupRow([family, stats]),
  );
  const labelRows = Object.entries(report.byLabel).map(([label, stats]) =>
    groupRow([label, stats]),
  );
  const categoryRows = Object.entries(report.byCategory).map(([category, stats]) =>
    groupRow([category, stats]),
  );
  const filterLines = context ? [
    `- filter category: ${quantSignalFilterValue(context.category)}`,
    `- filter family: ${quantSignalFilterValue(context.family)}`,
    `- filter label: ${quantSignalFilterValue(context.label)}`,
    `- filter preset: ${quantSignalFilterValue(context.preset)}`,
    `- filter top: ${quantSignalFilterValue(context.top)}`,
    `- filter horizon hours: ${quantSignalFilterValue(context.horizonHours)}`,
    `- filter max windows: ${quantSignalFilterValue(context.maxWindows)}`,
  ] : [];
  return [
    "# Quant Signal Backtest",
    "",
    `- generated at: ${report.generatedAt}`,
    `- window: ${report.from} -> ${report.to}`,
    `- horizon hours: ${report.horizonHours}`,
    `- observed horizon hours: min ${report.observedHorizonHours.min}, median ${report.observedHorizonHours.median}, max ${report.observedHorizonHours.max}`,
    ...filterLines,
    `- signals evaluated: ${report.signalsEvaluated}`,
    `- win rate: ${percent(report.winRate)}`,
    `- average return: ${percent(report.averageReturn)}`,
    `- median return: ${percent(report.medianReturn)}`,
    `- max drawdown: ${percent(report.maxDrawdown)}`,
    `- turnover: ${percent(report.turnover)}`,
    `- liquidity impact proxy: ${percent(report.liquidityImpactProxy)}`,
    `- false-positive proxy: ${percent(report.falsePositiveRateProxy)}`,
    "",
    "## By Family",
    "",
    "| family | count | win rate | average return | median return | false-positive proxy | liquidity impact |",
    "|---|---:|---:|---:|---:|---:|---:|",
    ...familyRows,
    "",
    "## By Label",
    "",
    "| label | count | win rate | average return | median return | false-positive proxy | liquidity impact |",
    "|---|---:|---:|---:|---:|---:|---:|",
    ...labelRows,
    "",
    "## By Category",
    "",
    "| category | count | win rate | average return | median return | false-positive proxy | liquidity impact |",
    "|---|---:|---:|---:|---:|---:|---:|",
    ...(categoryRows.length ? categoryRows : ["| none | 0 | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% |"]),
    "",
    ...report.notes.map((note) => `- ${note}`),
  ].join("\n");
}
