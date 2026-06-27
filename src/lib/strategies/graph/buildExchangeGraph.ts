import type { ExchangeRateEdge } from "@/lib/types";
import type {
  BuildExchangeGraphOptions,
  DroppedExchangeGraphEdge,
  ExchangeGraph,
} from "@/lib/strategies/graph/graphTypes";

const MAX_DROPPED_EDGE_SAMPLES_PER_REASON = 3;

export const DEFAULT_EXCHANGE_GRAPH_OPTIONS: Required<BuildExchangeGraphOptions> = {
  minConfidence: 0.25,
  maxEdges: 180,
  maxOutgoing: 8,
};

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
  const deduped = dedupeDirectedEdges(exchangeEdges);
  let invalidRateEdges = 0;
  let lowConfidenceEdges = 0;
  const eligibleEdges = deduped.edges.filter((edge) => {
    if (!(edge.rate > 0)) {
      invalidRateEdges += 1;
      return false;
    }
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
