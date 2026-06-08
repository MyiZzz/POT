import type { ExchangeRateEdge } from "@/lib/types";

export type ExchangeGraph = {
  edges: ExchangeRateEdge[];
  adjacency: Map<string, ExchangeRateEdge[]>;
};

export type BuildExchangeGraphOptions = {
  minConfidence?: number;
  maxEdges?: number;
  maxOutgoing?: number;
};

export type CycleSearchOptions = {
  length: number;
  seedLimit?: number;
  maxCycles?: number;
};
