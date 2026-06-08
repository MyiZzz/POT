import type { ExchangeRateEdge } from "@/lib/types";
import type { BuildExchangeGraphOptions, ExchangeGraph } from "@/lib/strategies/graph/graphTypes";

export function edgeKey(edge: Pick<ExchangeRateEdge, "fromAssetId" | "toAssetId">): string {
  return `${edge.fromAssetId}->${edge.toAssetId}`;
}

export function buildExchangeGraph(
  exchangeEdges: ExchangeRateEdge[],
  options: BuildExchangeGraphOptions = {},
): ExchangeGraph {
  const minConfidence = options.minConfidence ?? 0.25;
  const maxEdges = options.maxEdges ?? 180;
  const maxOutgoing = options.maxOutgoing ?? 8;
  const edges = [...exchangeEdges]
    .filter((edge) => edge.rate > 0 && edge.confidence >= minConfidence)
    .sort((a, b) => (b.volumeEx ?? 0) - (a.volumeEx ?? 0))
    .slice(0, maxEdges);
  const adjacency = new Map<string, ExchangeRateEdge[]>();

  for (const edge of edges) {
    const existing = adjacency.get(edge.fromAssetId) ?? [];
    if (!existing.some((candidate) => edgeKey(candidate) === edgeKey(edge))) {
      adjacency.set(
        edge.fromAssetId,
        [...existing, edge].sort((a, b) => (b.volumeEx ?? 0) - (a.volumeEx ?? 0)).slice(0, maxOutgoing),
      );
    }
  }

  return { edges, adjacency };
}
