import { Activity, BadgeDollarSign, GitBranch, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { AppChrome } from "@/components/AppChrome";
import { RefreshButton } from "@/components/RefreshButton";
import { RouteGraphAuditPanel } from "@/components/RouteGraphAuditSummary";
import { StrategyDetail } from "@/components/StrategyDetail";
import { StrategyTable } from "@/components/StrategyTable";
import { localeHref, relativeTimeLabel, resolveLocale, uiText } from "@/lib/i18n";
import { percent } from "@/lib/market/currencyUnits";
import { latestRefreshTime } from "@/lib/market/snapshots";
import { runDryRun } from "@/lib/simulation/dryRun";
import { loadMarketState } from "@/lib/storage";
import { buildStrategyBenchmarkEvidenceFromStrategies, strategyBenchmarkFamily } from "@/lib/strategies/benchmarkEvidence";
import { summarizeStrategyFamilies } from "@/lib/strategies/familyComparison";
import {
  filterStrategiesForScanner,
  scannerStrategyFiltersFromParams,
  scannerStrategyGraphCapsFromParams,
  scannerStrategyLimitFromParams,
  scannerStrategyPoolFromParams,
  type ScannerStrategyFilters,
  type ScannerStrategyGraphCaps,
} from "@/lib/strategies/strategyFilters";

function valueFromParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function loadScannerPageData(
  params: Record<string, string | string[] | undefined>,
  filters: ScannerStrategyFilters,
  graphCaps: ScannerStrategyGraphCaps,
) {
  const top = scannerStrategyLimitFromParams(params, 20);
  const pool = Math.max(top, scannerStrategyPoolFromParams(params, 250));
  const state = await loadMarketState(true);
  const dryRun = runDryRun(state, {
    top: pool,
    minRoi: Math.min(0.03, filters.minRoiPct / 100),
    minLiquidity: Math.min(10, filters.minLiquidityScore),
    minSpreadPersistence: filters.minSpreadPersistencePct / 100,
    maxSourceDisagreement: filters.maxSourceDisagreementPct / 100,
    ...graphCaps,
  });

  return {
    state,
    dryRun,
    top,
    pool,
    strategies: filterStrategiesForScanner(dryRun.strategies, filters).slice(0, top),
  };
}

export default async function ScannerPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const locale = resolveLocale(params);
  const filters = scannerStrategyFiltersFromParams(params);
  const graphCaps = scannerStrategyGraphCapsFromParams(params);
  const selectedStrategyId = valueFromParam(params.detail);
  const filterKey = [
    filters.minRoiPct,
    filters.minLiquidityScore,
    filters.minSpreadPersistencePct,
    filters.maxSourceDisagreementPct,
    filters.risk,
    filters.type,
    filters.family,
    filters.sourceId,
    filters.freshness,
    graphCaps.graphMaxEdges ?? "",
    graphCaps.graphMaxOutgoing ?? "",
  ].join("|");
  const t = uiText[locale];
  const { state, strategies, dryRun, top, pool } = await loadScannerPageData(params, filters, graphCaps);
  const visibleStrategies = strategies;
  const lastRefresh = latestRefreshTime(state.snapshots) ?? state.refreshedAt;
  const familySummary = summarizeStrategyFamilies(visibleStrategies);
  const bestRoi = visibleStrategies[0]?.netRoi ?? 0;
  const selectedStrategy = strategies.find((strategy) => strategy.id === selectedStrategyId) ?? visibleStrategies[0] ?? strategies[0] ?? null;
  const benchmark = selectedStrategy ? buildStrategyBenchmarkEvidenceFromStrategies(state, strategies) : null;
  const selectedBenchmarkFamily = selectedStrategy && benchmark ? strategyBenchmarkFamily(benchmark, selectedStrategy.type) : null;

  return (
    <AppChrome
      locale={locale}
      active="scanner"
      league={state.league}
      updatedAt={relativeTimeLabel(lastRefresh, locale)}
      actions={<RefreshButton locale={locale} />}
    >
      <header className="workspaceHeader">
        <div>
          <p className="eyebrow">{t.appEyebrow}</p>
          <h1>{t.marketScanner}</h1>
        </div>
        <Link className="textLink" href={localeHref("/", locale)}>{t.dashboard}</Link>
      </header>

      <section className="statusStrip" aria-label="scanner status">
        <div className="metric">
          <ShieldCheck aria-hidden />
          <span><strong>{visibleStrategies.length}</strong><small>visible candidates</small></span>
        </div>
        <div className="metric">
          <BadgeDollarSign aria-hidden />
          <span><strong>{percent(bestRoi)}</strong><small>best net ROI</small></span>
        </div>
        <div className="metric">
          <Activity aria-hidden />
          <span><strong>{familySummary.baselineCandidateCount}</strong><small>baseline candidates</small></span>
        </div>
        <div className="metric">
          <Activity aria-hidden />
          <span><strong>{familySummary.experimentalCandidateCount}</strong><small>experimental candidates</small></span>
        </div>
        <div className="metric">
          <GitBranch aria-hidden />
          <span><strong>{dryRun.graphAudit.retainedEdges.toLocaleString("en-US")}</strong><small>retained graph edges</small></span>
        </div>
      </section>

      <RouteGraphAuditPanel audit={dryRun.graphAudit} guide={dryRun.graphAuditGuide} />
      {selectedStrategy ? (
        <div id="strategy-detail-panel">
          <StrategyDetail strategy={selectedStrategy} locale={locale} benchmarkFamily={selectedBenchmarkFamily} />
        </div>
      ) : null}
      <StrategyTable key={filterKey} strategies={strategies} locale={locale} initialFilters={filters} initialGraphCaps={graphCaps} initialTop={top} initialPool={pool} graphAudit={dryRun.graphAudit} />
    </AppChrome>
  );
}
