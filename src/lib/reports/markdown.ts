import { ex, percent, score } from "@/lib/market/currencyUnits";
import type { QuantSignalBacktestReport } from "@/lib/quant/backtest";
import type { QuantSignalReport } from "@/lib/quant/signals";
import type { ExchangeGraphAudit, ExchangeGraphAuditGuide } from "@/lib/strategies/graph/graphTypes";
import type { StrategyBenchmarkReport } from "@/lib/strategies/benchmarks";
import type { BacktestResult, SourceHealth, Strategy } from "@/lib/types";

export function sourceHealthMarkdown(health: SourceHealth[]): string {
  const rows = health.map((item) =>
    `| ${item.sourceId} | ${item.status} | ${item.lastCheckedAt} | ${item.freshnessMinutes ?? "n/a"} | ${item.sampleItemCount} | ${item.errorMessage ?? ""} |`,
  );
  return [
    "| source | status | last_checked_at | freshness_min | sample_item_count | error |",
    "|---|---:|---|---:|---:|---|",
    ...rows,
  ].join("\n");
}

export function strategiesMarkdown(strategies: Strategy[]): string {
  if (strategies.length === 0) {
    return "No strategy candidates passed the current filters.";
  }
  const rows = strategies.map((strategy, index) =>
    `| ${index + 1} | ${strategy.type} | ${strategy.title} | ${percent(strategy.netRoi)} | ${ex(strategy.netProfitEx)} | ${ex(strategy.volumeMinEx)} | ${ex(strategy.maxRecommendedSizeEx)} | ${ex(strategy.roundingLossEx)} | ${score(strategy.predictionScore)} | ${strategy.riskLevel} | ${strategy.freshnessMinutes} |`,
  );
  const detailLines = strategies.flatMap((strategy, index) => {
    const stepRows = strategy.steps.map((step, stepIndex) =>
      `| ${stepIndex + 1} | ${step.action} | ${step.assetName} | ${step.quantity} | ${step.expectedOutputQuantity ?? "n/a"} | ${step.dustQuantity ?? 0} | ${ex(step.dustEx ?? 0)} | ${step.priceEx ? ex(step.priceEx) : "n/a"} | ${step.notes} |`,
    );
    const sourceRows = strategy.sourceRefs.map((ref) =>
      `| ${ref.sourceId} | ${ref.assetName ?? ref.assetId ?? "rule"} | ${ref.capturedAt} | ${ref.priceField} | ${ref.priceEx ? ex(ref.priceEx) : "n/a"} |`,
    );

    return [
      "",
      `## ${index + 1}. ${strategy.title}`,
      "",
      `- id: ${strategy.id}`,
      `- type: ${strategy.type}`,
      `- risk: ${strategy.riskLevel}`,
      `- gross ROI: ${percent(strategy.grossRoi)}`,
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
      "| step | action | asset | input_qty | output_qty | dust_qty | dust_value | price | notes |",
      "|---:|---|---|---:|---:|---:|---:|---:|---|",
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
      "| source | asset | captured_at | field | price |",
      "|---|---|---|---|---:|",
      ...(sourceRows.length ? sourceRows : ["| none | n/a | n/a | n/a | n/a |"]),
    ];
  });

  return [
    "| rank | type | route | net_roi | net_profit | volume_min | max_size | rounding_loss | prediction | risk | freshness_min |",
    "|---:|---|---|---:|---:|---:|---:|---:|---:|---|---:|",
    ...rows,
    "",
    "# Execution Playbooks",
    ...detailLines,
    "",
    "Manual boundary: these are dry-run suggestions only. They do not execute trades, clicks, orders, or game input.",
  ].join("\n");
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
    `Backtest ${result.from} -> ${result.to}`,
    "",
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
    "| type | label | candidates | median ROI | max ROI | avg wear | liquidity | fill | false-positive proxy | gate failures | drawdown | persistence | recommendation |",
    "|---|---|---:|---:|---:|---:|---:|---:|---:|---|---|---|---|",
    ...rows.map((row) => `| ${row} |`),
    "",
    "## Research Notes",
    ...report.families.map((family) =>
      `- ${family.type}: ${family.reason} Hypothesis: ${family.hypothesis} Expected edge: ${family.expectedEdge} Liquidity: ${family.liquidityProfile} Fill: ${family.fillRiskProfile} Drawdown: ${family.drawdownEvidence.reason} Persistence: ${family.persistenceEvidence.reason}`,
    ),
    "",
    ...report.notes.map((note) => `- ${note}`),
  ].join("\n");
}

export function quantSignalMarkdown(report: QuantSignalReport): string {
  const rows = report.signals.map((signal, index) =>
    `| ${index + 1} | ${signal.assetName} | ${signal.family} | ${signal.label} | ${score(signal.score)} | ${percent(signal.confidence)} | ${signal.reasons[0] ?? ""} |`,
  );
  return [
    "# Quant Signals",
    "",
    `- generated at: ${report.generatedAt}`,
    `- league: ${report.league}`,
    `- signals: ${report.signals.length}`,
    "",
    "| rank | asset | family | label | score | confidence | primary reason |",
    "|---:|---|---|---|---:|---:|---|",
    ...rows,
    "",
    ...report.notes.map((note) => `- ${note}`),
  ].join("\n");
}

export function quantBacktestMarkdown(report: QuantSignalBacktestReport): string {
  const familyRows = Object.entries(report.byFamily).map(([family, stats]) =>
    `| ${family} | ${stats.count} | ${percent(stats.winRate)} | ${percent(stats.averageReturn)} | ${percent(stats.falsePositiveRateProxy)} | ${percent(stats.liquidityImpactProxy)} |`,
  );
  const labelRows = Object.entries(report.byLabel).map(([label, stats]) =>
    `| ${label} | ${stats.count} | ${percent(stats.winRate)} | ${percent(stats.averageReturn)} | ${percent(stats.falsePositiveRateProxy)} | ${percent(stats.liquidityImpactProxy)} |`,
  );
  const categoryRows = Object.entries(report.byCategory).map(([category, stats]) =>
    `| ${category} | ${stats.count} | ${percent(stats.winRate)} | ${percent(stats.averageReturn)} | ${percent(stats.falsePositiveRateProxy)} |`,
  );
  return [
    "# Quant Signal Backtest",
    "",
    `- generated at: ${report.generatedAt}`,
    `- window: ${report.from} -> ${report.to}`,
    `- horizon hours: ${report.horizonHours}`,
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
    "| family | count | win rate | average return | false-positive proxy | liquidity impact |",
    "|---|---:|---:|---:|---:|---:|",
    ...familyRows,
    "",
    "## By Label",
    "",
    "| label | count | win rate | average return | false-positive proxy | liquidity impact |",
    "|---|---:|---:|---:|---:|---:|",
    ...labelRows,
    "",
    "## By Category",
    "",
    "| category | count | win rate | average return | false-positive proxy |",
    "|---|---:|---:|---:|---:|",
    ...(categoryRows.length ? categoryRows : ["| none | 0 | 0.0% | 0.0% | 0.0% |"]),
    "",
    ...report.notes.map((note) => `- ${note}`),
  ].join("\n");
}
