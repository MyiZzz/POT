import type { ExchangeRateEdge } from "@/lib/types";
import type { BuildExchangeGraphOptions, ExchangeGraph } from "@/lib/strategies/graph/graphTypes";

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

function dedupeDirectedEdges(edges: ExchangeRateEdge[]): ExchangeRateEdge[] {
  const deduped = new Map<string, ExchangeRateEdge>();
  for (const edge of edges) {
    const key = edgeKey(edge);
    const current = deduped.get(key);
    if (!current || isPreferredEdge(edge, current)) {
      deduped.set(key, edge);
    }
  }
  return [...deduped.values()];
}

export function buildExchangeGraph(
  exchangeEdges: ExchangeRateEdge[],
  options: BuildExchangeGraphOptions = {},
): ExchangeGraph {
  const minConfidence = options.minConfidence ?? 0.25;
  const maxEdges = options.maxEdges ?? 180;
  const maxOutgoing = options.maxOutgoing ?? 8;
  const edges = dedupeDirectedEdges(exchangeEdges)
    .filter((edge) => edge.rate > 0 && edge.confidence >= minConfidence)
    .sort((a, b) => edgeCapacity(b) - edgeCapacity(a))
    .slice(0, maxEdges);
  const adjacency = new Map<string, ExchangeRateEdge[]>();

  for (const edge of edges) {
    const existing = adjacency.get(edge.fromAssetId) ?? [];
    if (!existing.some((candidate) => edgeKey(candidate) === edgeKey(edge))) {
      adjacency.set(
        edge.fromAssetId,
        [...existing, edge].sort((a, b) => edgeCapacity(b) - edgeCapacity(a)).slice(0, maxOutgoing),
      );
    }
  }

  return { edges, adjacency };
}
