import type { ExchangeRateEdge, MarketState } from "@/lib/types";

export function routeProduct(edges: ExchangeRateEdge[]): number {
  return edges.reduce((value, edge) => value * edge.rate, 1);
}

export function routeVolumeCap(edges: ExchangeRateEdge[]): number {
  return Math.min(...edges.map((edge) => edge.volumeEx ?? 100));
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
