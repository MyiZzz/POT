import { scanStrategies } from "@/lib/strategies/ranking";
import { buildExchangeGraphAuditGuide } from "@/lib/strategies/graph/auditGuide";
import { buildExchangeGraph, buildReferencePriceMap, DEFAULT_EXCHANGE_GRAPH_OPTIONS } from "@/lib/strategies/graph/buildExchangeGraph";
import type { ExchangeGraphAudit, ExchangeGraphAuditGuide } from "@/lib/strategies/graph/graphTypes";
import {
  filterStrategiesForScanner,
  scannerStrategyFiltersFromParams,
  scannerStrategyGraphCapsFromParams,
  scannerStrategyLimitFromParams,
  scannerStrategyPoolFromParams,
  type ScannerStrategyParamSource,
} from "@/lib/strategies/strategyFilters";
import type { MarketState, ScanOptions, Strategy } from "@/lib/types";

export type DryRunResult = {
  generatedAt: string;
  strategies: Strategy[];
  graphAudit: ExchangeGraphAudit;
  graphAuditGuide: ExchangeGraphAuditGuide;
  notes: string[];
  nextValidationTarget: string;
};

function graphAuditNote(audit: ExchangeGraphAudit): string {
  return [
    "Route graph audit:",
    `${audit.inputEdges} input edges`,
    `${audit.duplicateDirectedEdges} duplicate directed collapsed`,
    `${audit.invalidRateEdges} invalid-rate filtered`,
    `${audit.lowConfidenceEdges} low-confidence filtered`,
    `${audit.retainedEdges}/${audit.eligibleEdges} eligible retained by maxEdges=${audit.maxEdges}`,
    `${audit.maxEdgesDropped} dropped by maxEdges`,
    `${audit.maxOutgoingDropped} dropped by maxOutgoing=${audit.maxOutgoing}`,
  ].join(" ");
}

function droppedEdgeNote(audit: ExchangeGraphAudit): string | null {
  if (audit.droppedEdges.length === 0) {
    return null;
  }
  const sample = audit.droppedEdges
    .map((edge) => `${edge.key} (${edge.reason}, capacity ${edge.capacity.toFixed(2)}, confidence ${edge.confidence.toFixed(2)})`)
    .join("; ");
  return `Highest-impact route graph drops: ${sample}.`;
}

export function runDryRun(state: MarketState, options: ScanOptions = {}): DryRunResult {
  const strategies = scanStrategies(state, options);
  return buildDryRunEvidence(state, strategies, options);
}

export function runScannerDryRun(state: MarketState, params: ScannerStrategyParamSource, topFallback = 20) {
  const filters = scannerStrategyFiltersFromParams(params);
  const graphCaps = scannerStrategyGraphCapsFromParams(params);
  const top = scannerStrategyLimitFromParams(params, topFallback);
  const pool = Math.max(top, scannerStrategyPoolFromParams(params, 250));
  const result = runDryRun(state, {
    top: pool,
    minRoi: Math.min(0.03, filters.minRoiPct / 100),
    minLiquidity: Math.min(10, filters.minLiquidityScore),
    minSpreadPersistence: filters.minSpreadPersistencePct / 100,
    maxSourceDisagreement: filters.maxSourceDisagreementPct / 100,
    ...graphCaps,
  });
  return {
    filters,
    graphCaps,
    top,
    pool,
    result,
    filteredStrategies: filterStrategiesForScanner(result.strategies, filters).slice(0, top),
  };
}

export function buildDryRunEvidence(state: MarketState, strategies: Strategy[], options: ScanOptions = {}): DryRunResult {
  const graphAudit = buildExchangeGraph(state.exchangeEdges, {
    ...DEFAULT_EXCHANGE_GRAPH_OPTIONS,
    maxEdges: options.graphMaxEdges ?? DEFAULT_EXCHANGE_GRAPH_OPTIONS.maxEdges,
    maxOutgoing: options.graphMaxOutgoing ?? DEFAULT_EXCHANGE_GRAPH_OPTIONS.maxOutgoing,
    referencePricesByAsset: buildReferencePriceMap(state.snapshots),
  }).audit;
  const graphAuditGuide = buildExchangeGraphAuditGuide(graphAudit);
  const refreshedAt = Date.parse(state.refreshedAt);
  const nextValidationTarget = Number.isFinite(refreshedAt) ? new Date(refreshedAt + 60 * 60 * 1000).toISOString() : "unavailable";
  const optionalDroppedEdgeNote = droppedEdgeNote(graphAudit);
  const notes = [
    "Dry-run only: no game input, clicking, order placement, or trading is performed.",
    strategies.length
      ? `${strategies.length} strategy candidates passed conservative fee and wear filters.`
      : "No strategy passed filters. Check source health, liquidity, freshness, and min ROI.",
    graphAuditNote(graphAudit),
    graphAuditGuide.summary,
    ...(optionalDroppedEdgeNote ? [optionalDroppedEdgeNote] : []),
  ];
  return {
    generatedAt: state.refreshedAt,
    strategies,
    graphAudit,
    graphAuditGuide,
    notes,
    nextValidationTarget,
  };
}
