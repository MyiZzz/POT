import type { ExchangeGraphAudit, ExchangeGraphAuditGuide } from "@/lib/strategies/graph/graphTypes";

function percent(value: number): string {
  return `${value.toFixed(1)}%`;
}

function integer(value: number): string {
  return value.toLocaleString("en-US");
}

function retentionPct(audit: Pick<ExchangeGraphAudit, "eligibleEdges" | "retainedEdges">): number {
  if (audit.eligibleEdges === 0) {
    return 0;
  }
  return (audit.retainedEdges / audit.eligibleEdges) * 100;
}

function pressureLevel(retention: number, audit: ExchangeGraphAudit): ExchangeGraphAuditGuide["pressure"] {
  if (audit.maxEdgesDropped > audit.retainedEdges || audit.maxOutgoingDropped > audit.adjacencyEdges * 0.25 || retention < 20) {
    return "high";
  }
  if (audit.maxEdgesDropped > 0 || audit.maxOutgoingDropped > 0 || retention < 50) {
    return "moderate";
  }
  return "low";
}

export function buildExchangeGraphAuditGuide(audit: ExchangeGraphAudit): ExchangeGraphAuditGuide {
  const retention = retentionPct(audit);
  const pressure = pressureLevel(retention, audit);
  return {
    retentionPct: retention,
    pressure,
    summary: `Route graph search pressure is ${pressure}: ${percent(retention)} of eligible exchange edges enter cycle search after route caps.`,
    items: [
      {
        label: "retained edges",
        value: `${integer(audit.retainedEdges)} / ${integer(audit.eligibleEdges)}`,
        meaning: "Eligible edges are sorted by route capacity before the global cycle-search cap is applied.",
        action: "Treat low retention as a search breadth limit, not as a source-data failure.",
      },
      {
        label: "maxEdges drops",
        value: integer(audit.maxEdgesDropped),
        meaning: `These edges passed rate and confidence checks but fell below the global maxEdges=${audit.maxEdges} capacity cutoff.`,
        action: "Raise maxEdges only when backtests show useful candidates are consistently missing beyond the cap.",
      },
      {
        label: "maxOutgoing drops",
        value: integer(audit.maxOutgoingDropped),
        meaning: `These retained edges were skipped from adjacency because their source asset already used maxOutgoing=${audit.maxOutgoing} stronger outgoing quotes.`,
        action: "Review maxOutgoing when one high-liquidity asset, such as Divine, dominates route starts.",
      },
      {
        label: "duplicates",
        value: integer(audit.duplicateDirectedEdges),
        meaning: "Duplicate directed pairs are collapsed before graph ranking so repeated quotes cannot crowd out unique routes.",
        action: "Investigate source normalization when this rises unexpectedly.",
      },
    ],
  };
}
