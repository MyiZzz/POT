import type { ExchangeRateEdge, MarketSnapshot } from "@/lib/types";
import type {
  BuildExchangeGraphOptions,
  DroppedExchangeGraphEdge,
  ExchangeGraph,
  ReferencePriceBand,
} from "@/lib/strategies/graph/graphTypes";

const MAX_DROPPED_EDGE_SAMPLES_PER_REASON = 3;
const DEFAULT_MAX_IMPLIED_RATE_RATIO = 3.5;
const DEFAULT_MAX_REFERENCE_RATE_RATIO = 1.85;

export const DEFAULT_EXCHANGE_GRAPH_OPTIONS: Required<Pick<BuildExchangeGraphOptions, "minConfidence" | "maxEdges" | "maxOutgoing">> = {
  minConfidence: 0.25,
  maxEdges: 480,
  maxOutgoing: 14,
};

export function buildReferencePriceMap(snapshots: MarketSnapshot[]): Map<string, ReferencePriceBand> {
  const referencePrices = new Map<string, ReferencePriceBand>();
  const record = (key: string, price: number) => {
    const existing = referencePrices.get(key);
    if (existing) {
      if (price < existing.min) existing.min = price;
      if (price > existing.max) existing.max = price;
    } else {
      referencePrices.set(key, { min: price, max: price });
    }
  };
  for (const snapshot of snapshots) {
    if (Number.isFinite(snapshot.priceEx) && snapshot.priceEx > 0) {
      record(snapshot.assetId, snapshot.priceEx);
      record(snapshot.assetName.toLowerCase(), snapshot.priceEx);
    }
  }
  return referencePrices;
}

function asBand(entry: number | ReferencePriceBand | undefined): ReferencePriceBand | undefined {
  if (entry === undefined) {
    return undefined;
  }
  if (typeof entry === "number") {
    return Number.isFinite(entry) && entry > 0 ? { min: entry, max: entry } : undefined;
  }
  return Number.isFinite(entry.min) && Number.isFinite(entry.max) && entry.min > 0 && entry.max > 0 ? entry : undefined;
}

function hasConsistentImpliedRate(
  edge: ExchangeRateEdge,
  referencePrices: ReadonlyMap<string, number | ReferencePriceBand> | undefined,
  maxImpliedRateRatio: number,
  maxReferenceRateRatio: number,
): boolean {
  if (referencePrices && referencePrices.size > 0) {
    const refFrom = asBand(referencePrices.get(edge.fromAssetId) ?? referencePrices.get(edge.fromAssetName.toLowerCase()));
    const refTo = asBand(referencePrices.get(edge.toAssetId) ?? referencePrices.get(edge.toAssetName.toLowerCase()));
    if (refFrom && refTo) {
      // Implied ratio spans [edge.rate * refTo.min / refFrom.max, edge.rate * refTo.max / refFrom.min].
      // Valid if this interval intersects [1 / maxReferenceRateRatio, maxReferenceRateRatio].
      const lowRatio = (edge.rate * refTo.min) / refFrom.max;
      const highRatio = (edge.rate * refTo.max) / refFrom.min;
      const minRefRatio = 1 / maxReferenceRateRatio;
      if (!Number.isFinite(lowRatio) || !Number.isFinite(highRatio) || highRatio < minRefRatio || lowRatio > maxReferenceRateRatio) {
        return false;
      }
    }
  }
  const minRatio = 1 / maxImpliedRateRatio;
  if (
    edge.fromPriceEx !== undefined
    && edge.toPriceEx !== undefined
    && Number.isFinite(edge.fromPriceEx)
    && Number.isFinite(edge.toPriceEx)
    && edge.fromPriceEx > 0
    && edge.toPriceEx > 0
  ) {
    const selfRatio = (edge.rate * edge.toPriceEx) / edge.fromPriceEx;
    if (!Number.isFinite(selfRatio) || selfRatio < minRatio || selfRatio > maxImpliedRateRatio) {
      return false;
    }
  }
  return true;
}

export function edgeKey(edge: Pick<ExchangeRateEdge, "fromAssetId" | "toAssetId">): string {
  return `${edge.fromAssetId}->${edge.toAssetId}`;
}

function edgeCapacity(edge: ExchangeRateEdge): number {
  return edge.volumeEx ?? edge.stock ?? 0;
}

function isPreferredEdge(candidate: ExchangeRateEdge, current: ExchangeRateEdge): boolean {
  const candidateCapacity = edgeCapacity(candidate);
  const currentCapacity = edgeCapacity(current);
  if (candidateCapacity !== currentCapacity) {
    return candidateCapacity > currentCapacity;
  }
  return candidate.confidence > current.confidence;
}

function summarizeDroppedEdge(edge: ExchangeRateEdge, reason: DroppedExchangeGraphEdge["reason"]): DroppedExchangeGraphEdge {
  return {
    key: edgeKey(edge),
    reason,
    fromAssetName: edge.fromAssetName,
    toAssetName: edge.toAssetName,
    capacity: edgeCapacity(edge),
    confidence: edge.confidence,
  };
}

function dedupeDirectedEdges(edges: ExchangeRateEdge[]): { duplicateDirectedEdges: number; edges: ExchangeRateEdge[] } {
  const deduped = new Map<string, ExchangeRateEdge>();
  for (const edge of edges) {
    const key = edgeKey(edge);
    const current = deduped.get(key);
    if (!current || isPreferredEdge(edge, current)) {
      deduped.set(key, edge);
    }
  }
  return {
    duplicateDirectedEdges: edges.length - deduped.size,
    edges: [...deduped.values()],
  };
}

export function buildExchangeGraph(
  exchangeEdges: ExchangeRateEdge[],
  options: BuildExchangeGraphOptions = {},
): ExchangeGraph {
  const minConfidence = options.minConfidence ?? DEFAULT_EXCHANGE_GRAPH_OPTIONS.minConfidence;
  const maxEdges = options.maxEdges ?? DEFAULT_EXCHANGE_GRAPH_OPTIONS.maxEdges;
  const maxOutgoing = options.maxOutgoing ?? DEFAULT_EXCHANGE_GRAPH_OPTIONS.maxOutgoing;
  const maxImpliedRateRatio = options.maxImpliedRateRatio ?? DEFAULT_MAX_IMPLIED_RATE_RATIO;
  const maxReferenceRateRatio = options.maxImpliedRateRatio ?? DEFAULT_MAX_REFERENCE_RATE_RATIO;
  // Filter invalid/ghost rates before deduplication so a corrupt edge never shadows a valid quote.
  let invalidRateEdges = 0;
  const validRateEdges = exchangeEdges.filter((edge) => {
    if (!(Number.isFinite(edge.rate) && edge.rate > 0)) {
      invalidRateEdges += 1;
      return false;
    }
    if (!hasConsistentImpliedRate(edge, options.referencePricesByAsset, maxImpliedRateRatio, maxReferenceRateRatio)) {
      invalidRateEdges += 1;
      return false;
    }
    return true;
  });
  const deduped = dedupeDirectedEdges(validRateEdges);
  let lowConfidenceEdges = 0;
  const eligibleEdges = deduped.edges.filter((edge) => {
    if (!(edge.confidence >= minConfidence)) {
      lowConfidenceEdges += 1;
      return false;
    }
    return true;
  }).sort((a, b) => edgeCapacity(b) - edgeCapacity(a));
  const edges = eligibleEdges.slice(0, maxEdges);
  const droppedEdges = eligibleEdges.slice(maxEdges, maxEdges + MAX_DROPPED_EDGE_SAMPLES_PER_REASON)
    .map((edge) => summarizeDroppedEdge(edge, "max_edges"));
  const adjacency = new Map<string, ExchangeRateEdge[]>();
  let maxOutgoingDropped = 0;
  let maxOutgoingDroppedSamples = 0;

  for (const edge of edges) {
    const existing = adjacency.get(edge.fromAssetId) ?? [];
    if (existing.length < maxOutgoing) {
      existing.push(edge);
      adjacency.set(edge.fromAssetId, existing);
    } else {
      maxOutgoingDropped += 1;
      if (maxOutgoingDroppedSamples < MAX_DROPPED_EDGE_SAMPLES_PER_REASON) {
        droppedEdges.push(summarizeDroppedEdge(edge, "max_outgoing"));
        maxOutgoingDroppedSamples += 1;
      }
    }
  }

  const adjacencyEdges = [...adjacency.values()].reduce((sum, items) => sum + items.length, 0);

  return {
    edges,
    adjacency,
    audit: {
      inputEdges: exchangeEdges.length,
      duplicateDirectedEdges: deduped.duplicateDirectedEdges,
      invalidRateEdges,
      lowConfidenceEdges,
      eligibleEdges: eligibleEdges.length,
      retainedEdges: edges.length,
      maxEdges,
      maxEdgesDropped: Math.max(0, eligibleEdges.length - edges.length),
      adjacencyEdges,
      maxOutgoing,
      maxOutgoingDropped,
      droppedEdges,
    },
  };
}
