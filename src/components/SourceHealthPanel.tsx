import { AlertTriangle, CheckCircle2, CircleSlash } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { localizePhrase, statusLabel, uiText } from "@/lib/i18n";
import type { SourceHealth } from "@/lib/types";

function StatusIcon({ status }: { status: SourceHealth["status"] }) {
  if (status === "ok") {
    return <CheckCircle2 aria-hidden className="okIcon" size={16} />;
  }
  if (status === "disabled") {
    return <CircleSlash aria-hidden className="mutedIcon" size={16} />;
  }
  return <AlertTriangle aria-hidden className="warnIcon" size={16} />;
}

export function SourceHealthPanel({ health, locale }: { health: SourceHealth[]; locale: Locale }) {
  const t = uiText[locale];
  return (
    <section className="panel" id="sources">
      <div className="panelHeader">
        <div>
          <p className="eyebrow">{t.sourceHealth}</p>
          <h2>{t.adaptersFallback}</h2>
        </div>
      </div>
      <div className="tableWrap">
        <table>
          <thead>
            <tr>
              <th>{t.source}</th>
              <th>{t.status}</th>
              <th>{t.freshness}</th>
              <th>{t.samples}</th>
              <th>{t.policy}</th>
            </tr>
          </thead>
          <tbody>
            {health.map((source) => (
              <tr key={source.sourceId}>
                <td>{source.sourceId}</td>
                <td>
                  <span className="statusCell">
                    <StatusIcon status={source.status} />
                    {statusLabel(source.status, locale)}
                  </span>
                </td>
                <td>{source.freshnessMinutes ?? "n/a"}</td>
                <td>{source.sampleItemCount}</td>
                <td>
                  <span title={source.errorMessage ?? source.rateLimitPolicy}>{localizePhrase(source.rateLimitPolicy, locale)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
