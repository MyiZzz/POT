import Link from "next/link";
import { Activity, BarChart3, Gauge, TrendingUp } from "lucide-react";
import { AppChrome } from "@/components/AppChrome";
import { buildQuantSignalReport } from "@/lib/quant/signals";
import { loadMarketState } from "@/lib/storage";
import { assetNameLabel, localeHref, resolveLocale } from "@/lib/i18n";
import { percent, score } from "@/lib/market/currencyUnits";

export default async function QuantPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const locale = resolveLocale(params);
  const state = await loadMarketState(true);
  const report = buildQuantSignalReport(state, { top: 120 });
  const accumulateCount = report.byLabel["Accumulate Candidate"];
  const avoidCount = report.byLabel["Avoid / Distribution Risk"];

  return (
    <AppChrome locale={locale} active="quant" league={state.league} updatedAt={report.generatedAt}>
      <header className="workspaceHeader">
        <div>
          <p className="eyebrow">Quant signals</p>
          <h1>Quant</h1>
        </div>
        <Link className="textLink" href={localeHref("/market", locale)}>Market</Link>
      </header>

      <section className="statusStrip">
        <div className="metric">
          <TrendingUp aria-hidden />
          <span><strong>{report.signals.length}</strong><small>signals</small></span>
        </div>
        <div className="metric">
          <Gauge aria-hidden />
          <span><strong>{accumulateCount}</strong><small>accumulate candidates</small></span>
        </div>
        <div className="metric">
          <Activity aria-hidden />
          <span><strong>{avoidCount}</strong><small>avoid risks</small></span>
        </div>
        <div className="metric">
          <BarChart3 aria-hidden />
          <span><strong>{Object.keys(report.byFamily).length}</strong><small>families</small></span>
        </div>
        <div className="metric">
          <Activity aria-hidden />
          <span><strong>{state.league}</strong><small>league</small></span>
        </div>
      </section>

      <section className="twoColumn">
        <article className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Signal families</p>
              <h2>Current distribution</h2>
            </div>
          </div>
          <div className="tableWrap compactTable">
            <table>
              <thead>
                <tr><th>Family</th><th>Signals</th></tr>
              </thead>
              <tbody>
                {Object.entries(report.byFamily).map(([family, count]) => (
                  <tr key={family}><td>{family}</td><td>{count}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>

        <article className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Labels</p>
              <h2>Research buckets</h2>
            </div>
          </div>
          <div className="tableWrap compactTable">
            <table>
              <thead>
                <tr><th>Label</th><th>Count</th></tr>
              </thead>
              <tbody>
                {Object.entries(report.byLabel).map(([label, count]) => (
                  <tr key={label}><td>{label}</td><td>{count}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      </section>

      <section className="panel">
        <div className="panelHeader">
          <div>
            <p className="eyebrow">Explainable signals</p>
            <h2>Watch / Accumulate / Avoid</h2>
          </div>
        </div>
        <div className="tableWrap marketTable">
          <table>
            <thead>
              <tr><th>Asset</th><th>Family</th><th>Label</th><th>Score</th><th>Confidence</th><th>Reason</th></tr>
            </thead>
            <tbody>
              {report.signals.slice(0, 80).map((signal) => (
                <tr key={signal.id}>
                  <td>
                    <Link href={localeHref(`/market/${encodeURIComponent(signal.assetKey)}`, locale)}>
                      {assetNameLabel(signal.assetName, locale)}
                    </Link>
                    <small>{signal.category}</small>
                  </td>
                  <td>{signal.family}</td>
                  <td>{signal.label}</td>
                  <td>{score(signal.score)}</td>
                  <td>{percent(signal.confidence)}</td>
                  <td>{signal.reasons[0]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted">{report.notes.join(" ")}</p>
      </section>
    </AppChrome>
  );
}
