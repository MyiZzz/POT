import type { ExchangeGraphAudit, ExchangeGraphAuditGuide } from "@/lib/strategies/graph/graphTypes";

function integer(value: number): string {
  return value.toLocaleString("en-US");
}

function compact(value: number): string {
  if (value >= 1000000) {
    return `${(value / 1000000).toFixed(1)}M`;
  }
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1)}K`;
  }
  return value.toFixed(value >= 10 ? 0 : 1);
}

function retention(audit: ExchangeGraphAudit): string {
  if (audit.eligibleEdges === 0) {
    return "0%";
  }
  return `${((audit.retainedEdges / audit.eligibleEdges) * 100).toFixed(1)}%`;
}

export function RouteGraphAuditStrip({ audit }: { audit: ExchangeGraphAudit }) {
  return (
    <div className="strategyAuditStrip" aria-label="route graph audit summary">
      <span><small>retained</small><strong>{integer(audit.retainedEdges)} / {integer(audit.eligibleEdges)}</strong></span>
      <span><small>maxEdges drops</small><strong>{integer(audit.maxEdgesDropped)}</strong></span>
      <span><small>maxOutgoing drops</small><strong>{integer(audit.maxOutgoingDropped)}</strong></span>
      <span><small>duplicates</small><strong>{integer(audit.duplicateDirectedEdges)}</strong></span>
    </div>
  );
}

export function RouteGraphAuditPanel({ audit, guide }: { audit: ExchangeGraphAudit; guide: ExchangeGraphAuditGuide }) {
  return (
    <section className="panel routeGraphPanel">
      <div className="panelHeader">
        <div>
          <p className="eyebrow">Route graph audit</p>
          <h2>Pre-ranking edge retention</h2>
          <p className="panelSubtle">{guide.summary}</p>
        </div>
      </div>
      <div className="kpiGrid wide">
        <div><small>input</small><strong>{integer(audit.inputEdges)}</strong></div>
        <div><small>retained</small><strong>{retention(audit)}</strong></div>
        <div><small>maxEdges drops</small><strong>{integer(audit.maxEdgesDropped)}</strong></div>
        <div><small>maxOutgoing drops</small><strong>{integer(audit.maxOutgoingDropped)}</strong></div>
        <div><small>duplicates</small><strong>{integer(audit.duplicateDirectedEdges)}</strong></div>
        <div><small>invalid / low conf</small><strong>{integer(audit.invalidRateEdges)} / {integer(audit.lowConfidenceEdges)}</strong></div>
      </div>
      <div className="routeGraphDrops">
        <p className="eyebrow">Representative drops</p>
        <div className="routeGraphDropList">
          {audit.droppedEdges.map((edge) => (
            <span key={`${edge.reason}:${edge.key}`}>
              <strong>{edge.key}</strong>
              <small>{edge.reason} / cap {compact(edge.capacity)} / conf {edge.confidence.toFixed(2)}</small>
            </span>
          ))}
        </div>
      </div>
      <div className="routeGraphGuide">
        <div className="routeGraphGuideHeader">
          <p className="eyebrow">How to read it</p>
          <strong>{guide.pressure} pressure</strong>
        </div>
        <div className="routeGraphGuideList">
          {guide.items.map((item) => (
            <article key={item.label}>
              <div>
                <small>{item.label}</small>
                <strong>{item.value}</strong>
              </div>
              <p>{item.meaning}</p>
              <p>{item.action}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
