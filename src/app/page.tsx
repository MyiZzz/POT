import { Activity, BadgeDollarSign, Database, ShieldCheck } from "lucide-react";
import { AppChrome } from "@/components/AppChrome";
import { BacktestSummary } from "@/components/BacktestSummary";
import { PriceChart } from "@/components/PriceChart";
import { RefreshButton } from "@/components/RefreshButton";
import { SourceHealthPanel } from "@/components/SourceHealthPanel";
import { StrategyTable } from "@/components/StrategyTable";
import { getDashboardData } from "@/lib/dashboard";
import { localizePhrase, relativeTimeLabel, resolveLocale, uiText } from "@/lib/i18n";
import { latestRefreshTime } from "@/lib/market/snapshots";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const locale = resolveLocale(await searchParams);
  const t = uiText[locale];
  const { state, strategies, dryRun, backtest } = await getDashboardData();
  const lastRefresh = latestRefreshTime(state.snapshots) ?? state.refreshedAt;
  const lastRefreshLabel = relativeTimeLabel(lastRefresh, locale);
  const okSources = state.sourceHealth.filter((source) => source.status === "ok").length;
  const degradedSources = state.sourceHealth.filter((source) => source.status === "degraded").length;
  const bestRoi = strategies[0]?.netRoi ?? 0;
  const goldCap = strategies.length ? Math.max(...strategies.map((strategy) => strategy.wear.goldCost)) : 0;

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
          <Activity aria-hidden />
          <span>
            <strong>{goldCap.toLocaleString()}</strong>
            <small>{t.maxGoldFee}</small>
          </span>
        </div>
      </section>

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

      <StrategyTable strategies={strategies} locale={locale} />
      <div id="guide">
        <BacktestSummary result={backtest} locale={locale} />
      </div>
    </AppChrome>
  );
}
