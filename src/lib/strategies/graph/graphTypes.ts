import type { ExchangeRateEdge } from "@/lib/types";

export type DroppedExchangeGraphEdge = {
  key: string;
  reason: "max_edges" | "max_outgoing";
  fromAssetName: string;
  toAssetName: string;
  capacity: number;
  confidence: number;
};

export type ExchangeGraphAudit = {
  inputEdges: number;
  duplicateDirectedEdges: number;
  invalidRateEdges: number;
  lowConfidenceEdges: number;
  eligibleEdges: number;
  retainedEdges: number;
  maxEdges: number;
  maxEdgesDropped: number;
  adjacencyEdges: number;
  maxOutgoing: number;
  maxOutgoingDropped: number;
  droppedEdges: DroppedExchangeGraphEdge[];
};

export type ExchangeGraphAuditGuideItem = {
  label: string;
  value: string;
  meaning: string;
  action: string;
};

export type ExchangeGraphAuditGuide = {
  retentionPct: number;
  pressure: "low" | "moderate" | "high";
  summary: string;
  items: ExchangeGraphAuditGuideItem[];
};

export type ExchangeGraph = {
  edges: ExchangeRateEdge[];
  adjacency: Map<string, ExchangeRateEdge[]>;
  audit: ExchangeGraphAudit;
};

export type ReferencePriceBand = {
  min: number;
  max: number;
};

export type BuildExchangeGraphOptions = {
  minConfidence?: number;
  maxEdges?: number;
  maxOutgoing?: number;
  referencePricesByAsset?: ReadonlyMap<string, number | ReferencePriceBand>;
  maxImpliedRateRatio?: number;
};

export type CycleSearchOptions = {
  length: number;
  seedLimit?: number;
  maxCycles?: number;
  minProduct?: number;
};
