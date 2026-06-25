import type { ExchangeRateEdge, MarketState } from "@/lib/types";

export function routeProduct(edges: ExchangeRateEdge[]): number {
  return edges.reduce((value, edge) => value * edge.rate, 1);
}

function edgeCapacityEx(edge: ExchangeRateEdge): number {
  if (edge.volumeEx !== undefined && Number.isFinite(edge.volumeEx) && edge.volumeEx >= 0) {
    return edge.volumeEx;
  }
  if (edge.stock !== undefined && Number.isFinite(edge.stock) && edge.stock >= 0) {
    return edge.stock;
  }
  return 0;
}

export function routeVolumeCap(edges: ExchangeRateEdge[]): number {
  if (edges.length === 0) {
    return 0;
  }
  return Math.min(...edges.map(edgeCapacityEx));
}

export function routeLiquidityScore(edges: ExchangeRateEdge[]): number {
  return Math.round(Math.min(...edges.map((edge) => edge.confidence * 100)));
}

export function routeFreshnessMinutes(state: Pick<MarketState, "refreshedAt">, edges: ExchangeRateEdge[]): number {
  return Math.max(
    ...edges.map((edge) => Math.max(0, Math.round((Date.parse(state.refreshedAt) - Date.parse(edge.capturedAt)) / 60_000))),
  );
}

export function routeTitle(edges: ExchangeRateEdge[]): string {
  return [...edges.map((edge) => edge.fromAssetName), edges[edges.length - 1].toAssetName].join(" -> ");
}
