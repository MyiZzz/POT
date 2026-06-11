import { Activity, AlertTriangle, BadgeDollarSign, Database, Eye, ShieldCheck, TrendingUp } from "lucide-react";
import Link from "next/link";
import { AppChrome } from "@/components/AppChrome";
import { BacktestSummary } from "@/components/BacktestSummary";
import { PriceChart } from "@/components/PriceChart";
import { RefreshButton } from "@/components/RefreshButton";
import { RouteGraphAuditPanel } from "@/components/RouteGraphAuditSummary";
import { SourceHealthPanel } from "@/components/SourceHealthPanel";
import { StrategyTable } from "@/components/StrategyTable";
import { dashboardSignalAlerts, dashboardSignalLeaders, dashboardSyncStatus, getDashboardData } from "@/lib/dashboard";
import { assetNameLabel, localeHref, localizePhrase, relativeTimeLabel, resolveLocale, uiText } from "@/lib/i18n";
import { percent, score } from "@/lib/market/currencyUnits";
import { latestRefreshTime } from "@/lib/market/snapshots";
import { scannerStrategyFiltersFromParams } from "@/lib/strategies/strategyFilters";

const signalLeaderMeta = {
  "Accumulate Candidate": { title: "Accumulate leaders", Icon: TrendingUp },
  Watch: { title: "Watch movers", Icon: Eye },
  "Avoid / Distribution Risk": { title: "Avoid risks", Icon: AlertTriangle },
  Experimental: { title: "Experimental", Icon: Activity },
} as const;

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const locale = resolveLocale(params);
  const scannerFilters = scannerStrategyFiltersFromParams(params);
  const scannerFilterKey = [
    scannerFilters.minRoiPct,
    scannerFilters.minLiquidityScore,
    scannerFilters.risk,
    scannerFilters.type,
    scannerFilters.sourceId,
    scannerFilters.freshness,
  ].join("|");
  const t = uiText[locale];
  const { state, strategies, dryRun, backtest, ingestion, quantReport, quantBacktest } = await getDashboardData();
  const lastRefresh = latestRefreshTime(state.snapshots) ?? state.refreshedAt;
  const lastRefreshLabel = relativeTimeLabel(lastRefresh, locale);
  const okSources = state.sourceHealth.filter((source) => source.status === "ok").length;
  const degradedSources = state.sourceHealth.filter((source) => source.status === "degraded").length;
  const bestRoi = strategies[0]?.netRoi ?? 0;
  const syncStatus = dashboardSyncStatus(ingestion).replaceAll("_", " ");
  const signalAlerts = dashboardSignalAlerts(quantReport);
  const signalLeaderGroups = dashboardSignalLeaders(quantReport);

  return (
    <AppChrome
      locale={locale}
      active="scanner"
      league={state.league}
      updatedAt={lastRefreshLabel}
      actions={<RefreshButton locale={locale} />}
    >
      <header className="workspaceHeader">
        <div>
          <p className="eyebrow">{t.appEyebrow}</p>
          <h1>{t.marketScanner}</h1>
        </div>
        <p>{t.appTitle}</p>
      </header>

      <section className="statusStrip" aria-label="market status">
        <div className="metric">
          <ShieldCheck aria-hidden />
          <span>
            <strong>{state.league}</strong>
            <small>{t.league}</small>
          </span>
        </div>
        <div className="metric">
          <Database aria-hidden />
          <span>
            <strong>{lastRefreshLabel}</strong>
            <small>{t.lastRefresh}</small>
          </span>
        </div>
        <div className="metric">
          <Activity aria-hidden />
          <span>
            <strong>{okSources} {t.ok} / {degradedSources} {t.degraded}</strong>
            <small>{t.sourceHealthMetric}</small>
          </span>
        </div>
        <div className="metric">
          <BadgeDollarSign aria-hidden />
          <span>
            <strong>{(bestRoi * 100).toFixed(1)}%</strong>
            <small>{t.bestProfitLoss}</small>
          </span>
        </div>
        <div className="metric">
          <Database aria-hidden />
          <span>
            <strong>{syncStatus}</strong>
            <small>cloud/local sync</small>
          </span>
        </div>
      </section>

      <RouteGraphAuditPanel audit={dryRun.graphAudit} guide={dryRun.graphAuditGuide} />

      <section className="twoColumn">
        <SourceHealthPanel health={state.sourceHealth} locale={locale} />
        <div className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">{t.nextValidation}</p>
              <h2>{dryRun.nextValidationTarget}</h2>
            </div>
          </div>
          <PriceChart data={backtest.equityCurve} />
          <p className="muted">{dryRun.notes.map((note) => localizePhrase(note, locale)).join(" ")}</p>
        </div>
      </section>

      <section className="twoColumn">
        <article className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Long-term quant</p>
              <h2>Signal buckets and replay</h2>
            </div>
            <Link className="textLink" href={localeHref("/quant", locale)}>Quant</Link>
          </div>
          <div className="kpiGrid wide">
            <div><small>watch</small><strong>{quantReport.byLabel.Watch}</strong></div>
            <div><small>accumulate</small><strong>{quantReport.byLabel["Accumulate Candidate"]}</strong></div>
            <div><small>avoid</small><strong>{quantReport.byLabel["Avoid / Distribution Risk"]}</strong></div>
            <div><small>experimental</small><strong>{quantReport.byLabel.Experimental}</strong></div>
            <div><small>signal win</small><strong>{percent(quantBacktest.winRate)}</strong></div>
            <div><small>false positives</small><strong>{percent(quantBacktest.falsePositiveRateProxy)}</strong></div>
          </div>
          <PriceChart data={quantBacktest.equityCurve.map((point) => ({ time: point.time, equityEx: point.equity }))} label="dashboard quant replay equity" />
          <p className="muted">{quantBacktest.notes[0]} {ingestion.sync?.notes[0] ?? "Cloud warehouse sync will appear here when DATABASE_URL is configured."}</p>
        </article>

        <article className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Momentum / reversion / volume</p>
              <h2>Long-term quant leaders</h2>
            </div>
            <Link className="textLink" href={localeHref("/backtest", locale)}>Backtest</Link>
          </div>
          <div className="moverGrid quantLeaderGrid">
            {signalLeaderGroups.map((group) => {
              const { title, Icon } = signalLeaderMeta[group.label];
              return (
                <div className="moverColumn" key={group.label}>
                  <h3><Icon aria-hidden /> {title} <small>{group.total}</small></h3>
                  <ul className="moverList">
                    {group.signals.map((signal) => (
                      <li key={signal.id}>
                        <span>
                          <Link href={localeHref(`/market/${encodeURIComponent(signal.assetKey)}`, locale)}>
                            {assetNameLabel(signal.assetName, locale)}
                          </Link>
                          <small>{signal.family} / {signal.category}</small>
                          <small className="moverReason">{signal.reasons[0]}</small>
                        </span>
                        <strong>{score(signal.score)}</strong>
                      </li>
                    ))}
                    {!group.signals.length ? (
                      <li>
                        <span><small>No current signals</small></span>
                        <strong>0</strong>
                      </li>
                    ) : null}
                  </ul>
                </div>
              );
            })}
          </div>
          <div className="tableWrap compactTable">
            <table>
              <thead>
                <tr><th>Family</th><th>Asset</th><th>Label</th><th>Score</th><th>Reason</th></tr>
              </thead>
              <tbody>
                {signalAlerts.map((signal) => (
                  <tr key={signal.id}>
                    <td>{signal.family}</td>
                    <td>
                      <Link href={localeHref(`/market/${encodeURIComponent(signal.assetKey)}`, locale)}>
                        {assetNameLabel(signal.assetName, locale)}
                      </Link>
                      <small>{signal.category}</small>
                    </td>
                    <td>{signal.label}</td>
                    <td>{score(signal.score)}</td>
                    <td>{signal.reasons[0]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      </section>

      <StrategyTable key={scannerFilterKey} strategies={strategies} locale={locale} initialFilters={scannerFilters} graphAudit={dryRun.graphAudit} />
      <div id="guide">
        <BacktestSummary result={backtest} locale={locale} />
      </div>
    </AppChrome>
  );
}
