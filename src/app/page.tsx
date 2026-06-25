import { Activity, AlertTriangle, BadgeDollarSign, Database, Eye, ShieldCheck, TrendingUp } from "lucide-react";
import Link from "next/link";
import { AppChrome } from "@/components/AppChrome";
import { BacktestSummary } from "@/components/BacktestSummary";
import { PriceChart } from "@/components/PriceChart";
import { RefreshButton } from "@/components/RefreshButton";
import { RouteGraphAuditPanel } from "@/components/RouteGraphAuditSummary";
import { SourceHealthPanel } from "@/components/SourceHealthPanel";
import { dashboardIngestionErrorSummary, dashboardQuantCategoryHref, dashboardQuantFamilyHref, dashboardQuantLabelHref, dashboardQuantPresetHandoffs, dashboardQuantPresetHref, dashboardQuantReplayCategories, dashboardQuantReplayFamilies, dashboardQuantReplayLabels, dashboardSignalAlerts, dashboardSignalLeaders, dashboardSyncStatus, getDashboardData } from "@/lib/dashboard";
import { assetNameLabel, localeHref, localizePhrase, relativeTimeLabel, resolveLocale, strategyTypeLabel, uiText } from "@/lib/i18n";
import { ex, percent, score } from "@/lib/market/currencyUnits";
import { latestRefreshTime } from "@/lib/market/snapshots";

const signalLeaderMeta = {
  "Accumulate Candidate": { title: "Accumulate leaders", Icon: TrendingUp },
  Watch: { title: "Watch movers", Icon: Eye },
  "Avoid / Distribution Risk": { title: "Avoid risks", Icon: AlertTriangle },
  Experimental: { title: "Experimental", Icon: Activity },
} as const;

function redactedOpsText(value: string): string {
  return value
    .replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted database url]")
    .replace(/((?:password|credential|secret|token)[\w-]*=)[^\s;,]+/gi, "$1[redacted]");
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const locale = resolveLocale(params);
  const t = uiText[locale];
  const { state, strategies, dryRun, backtest, ingestion, quantReport, quantBacktest } = await getDashboardData();
  const lastRefresh = latestRefreshTime(state.snapshots) ?? state.refreshedAt;
  const lastRefreshLabel = relativeTimeLabel(lastRefresh, locale);
  const okSources = state.sourceHealth.filter((source) => source.status === "ok").length;
  const degradedSources = state.sourceHealth.filter((source) => source.status === "degraded").length;
  const bestRoi = strategies[0]?.netRoi ?? 0;
  const syncStatus = dashboardSyncStatus(ingestion).replaceAll("_", " ");
  const ingestionErrorSummary = dashboardIngestionErrorSummary(ingestion);
  const latestIngestionRuns = ingestionErrorSummary.latestRuns;
  const latestIngestionRun = latestIngestionRuns[0];
  const signalAlerts = dashboardSignalAlerts(quantReport);
  const signalLeaderGroups = dashboardSignalLeaders(quantReport);
  const quantReplayFamilies = dashboardQuantReplayFamilies(quantBacktest);
  const quantReplayLabels = dashboardQuantReplayLabels(quantBacktest);
  const quantReplayCategories = dashboardQuantReplayCategories(quantBacktest);
  const quantPresetHandoffs = dashboardQuantPresetHandoffs();

  return (
    <AppChrome
      locale={locale}
      active="dashboard"
      league={state.league}
      updatedAt={lastRefreshLabel}
      actions={<RefreshButton locale={locale} />}
    >
      <header className="workspaceHeader">
        <div>
          <p className="eyebrow">{t.appEyebrow}</p>
          <h1>{t.dashboard}</h1>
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

      <section className="panel">
        <div className="panelHeader">
          <div>
            <p className="eyebrow">Ingestion operations</p>
            <h2>Latest warehouse run and errors</h2>
          </div>
          <Link className="textLink" href={localeHref("/sources", locale)}>Sources</Link>
        </div>
        <div className="kpiGrid wide">
          <div><small>cache</small><strong>{ingestion.cache.freshness.status}</strong></div>
          <div><small>cache age min</small><strong>{ingestion.cache.ageMinutes ?? "n/a"}</strong></div>
          <div><small>remote sync</small><strong>{syncStatus}</strong></div>
          <div><small>latest run</small><strong>{latestIngestionRun?.status ?? "unavailable"}</strong></div>
          <div><small>failed runs</small><strong>{ingestionErrorSummary.failedRunCount}</strong></div>
          <div><small>error messages</small><strong>{ingestionErrorSummary.errorCount}</strong></div>
        </div>
        <div className="tableWrap compactTable">
          <table>
            <thead>
              <tr><th>Target</th><th>Mode</th><th>Source</th><th>Status</th><th>Started</th><th>Rows</th><th>Errors</th></tr>
            </thead>
            <tbody>
              {latestIngestionRuns.length ? latestIngestionRuns.map((run) => (
                <tr key={`${run.target}-${run.runId}`}>
                  <td>{run.target}</td>
                  <td>{run.mode}</td>
                  <td>{run.sourceId ?? "n/a"}</td>
                  <td>{run.status}</td>
                  <td>{run.startedAt}</td>
                  <td>{run.rowsInserted} / {run.rowsUpdated}</td>
                  <td>{run.errorMessages.length ? run.errorMessages.map(redactedOpsText).join("; ") : "none"}</td>
                </tr>
              )) : (
                <tr><td colSpan={7}>No warehouse ingestion run evidence available</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {ingestionErrorSummary.errors.length ? (
          <>
            <h3>Ingestion errors</h3>
            <ul className="plainList">
              {ingestionErrorSummary.errors.slice(0, 4).map((error) => (
                <li key={error}>{redactedOpsText(error)}</li>
              ))}
            </ul>
          </>
        ) : (
          <p className="muted">No persisted ingestion errors reported by warehouse status.</p>
        )}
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
          <div className="tableWrap compactTable">
            <table>
              <thead>
                <tr><th>Replay bucket</th><th>Signals</th><th>Win</th><th>Avg return</th><th>False+</th><th>Liquidity</th><th>Open</th></tr>
              </thead>
              <tbody>
                {quantReplayLabels.map((row) => (
                  <tr key={row.label}>
                    <td>{row.label}</td>
                    <td>{row.count}</td>
                    <td>{percent(row.winRate)}</td>
                    <td>{percent(row.averageReturn)}</td>
                    <td>{percent(row.falsePositiveRateProxy)}</td>
                    <td>{percent(row.liquidityImpactProxy)}</td>
                    <td>
                      <Link href={localeHref(dashboardQuantLabelHref("/quant", row.label), locale)}>signals</Link>
                      {" / "}
                      <Link href={localeHref(dashboardQuantLabelHref("/backtest", row.label), locale)}>replay</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="tableWrap compactTable">
            <table>
              <thead>
                <tr><th>Replay family</th><th>Signals</th><th>Win</th><th>Avg return</th><th>False+</th><th>Liquidity</th><th>Open</th></tr>
              </thead>
              <tbody>
                {quantReplayFamilies.map((row) => (
                  <tr key={row.family}>
                    <td>{row.family}</td>
                    <td>{row.count}</td>
                    <td>{percent(row.winRate)}</td>
                    <td>{percent(row.averageReturn)}</td>
                    <td>{percent(row.falsePositiveRateProxy)}</td>
                    <td>{percent(row.liquidityImpactProxy)}</td>
                    <td>
                      <Link href={localeHref(dashboardQuantFamilyHref("/quant", row.family), locale)}>signals</Link>
                      {" / "}
                      <Link href={localeHref(dashboardQuantFamilyHref("/backtest", row.family), locale)}>replay</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="tableWrap compactTable">
            <table>
              <thead>
                <tr><th>Replay category</th><th>Signals</th><th>Win</th><th>Avg return</th><th>False+</th><th>Open</th></tr>
              </thead>
              <tbody>
                {quantReplayCategories.length ? quantReplayCategories.map((row) => (
                  <tr key={row.category}>
                    <td>{row.category}</td>
                    <td>{row.count}</td>
                    <td>{percent(row.winRate)}</td>
                    <td>{percent(row.averageReturn)}</td>
                    <td>{percent(row.falsePositiveRateProxy)}</td>
                    <td>
                      <Link href={localeHref(dashboardQuantCategoryHref("/quant", row.category), locale)}>signals</Link>
                      {" / "}
                      <Link href={localeHref(dashboardQuantCategoryHref("/backtest", row.category), locale)}>replay</Link>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={6}>No quant replay category evidence available</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="categoryStrip quantFilterStrip">
            {quantPresetHandoffs.map((preset) => (
              [
                <Link href={localeHref(dashboardQuantPresetHref("/quant", preset.id), locale)} key={`${preset.id}:signals`} title={preset.description}>{preset.title} <small>signals</small></Link>,
                <Link href={localeHref(dashboardQuantPresetHref("/backtest", preset.id), locale)} key={`${preset.id}:replay`} title={preset.description}>{preset.title} <small>replay</small></Link>,
              ]
            ))}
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
                  <h3>
                    <Icon aria-hidden /> {title}
                    <small>
                      {group.total} / <Link href={localeHref(dashboardQuantLabelHref("/quant", group.label), locale)}>signals</Link> / <Link href={localeHref(dashboardQuantLabelHref("/backtest", group.label), locale)}>replay</Link>
                    </small>
                  </h3>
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
                {signalAlerts.length ? signalAlerts.map((signal) => (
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
                )) : (
                  <tr><td colSpan={5}>No quant signal alerts available</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </article>
      </section>

      <section className="panel strategyPanel">
        <div className="panelHeader">
          <div>
            <p className="eyebrow">{t.dryRunScanner}</p>
            <h2>{t.topManualCandidates}</h2>
            <p className="panelSubtle">{strategies.length} {t.candidatesSubtitle}</p>
          </div>
          <Link className="textLink" href={localeHref("/scanner", locale)}>Scanner</Link>
        </div>
        <div className="tableWrap">
          <table>
            <thead>
              <tr><th>{t.item}</th><th>{t.type}</th><th>{t.profitLoss}</th><th>{t.net}</th><th>{t.suggestedSize}</th><th>{t.risk}</th></tr>
            </thead>
            <tbody>
              {strategies.length ? strategies.slice(0, 5).map((strategy) => (
                <tr key={strategy.id}>
                  <td>
                    <Link href={localeHref(`/strategies/${strategy.id}`, locale)}>{strategy.title}</Link>
                    <small>{strategy.sourceRefs.map((ref) => ref.sourceId).join(", ")}</small>
                  </td>
                  <td>{strategyTypeLabel(strategy.type, locale)}</td>
                  <td className={strategy.netRoi >= 0 ? "profitCell" : "lossCell"}>{percent(strategy.netRoi)}</td>
                  <td>{ex(strategy.netProfitEx)}</td>
                  <td>{ex(strategy.maxRecommendedSizeEx)}</td>
                  <td>{strategy.riskLevel}</td>
                </tr>
              )) : (
                <tr><td colSpan={6}>{t.noCandidates}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <div id="guide">
        <BacktestSummary result={backtest} locale={locale} />
      </div>
    </AppChrome>
  );
}
