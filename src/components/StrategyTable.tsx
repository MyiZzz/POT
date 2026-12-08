"use client";

import { ExternalLink, Eye, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { RouteGraphAuditStrip } from "@/components/RouteGraphAuditSummary";
import { StrategyGlyph } from "@/components/StrategyGlyph";
import type { Locale } from "@/lib/i18n";
import { localeHref, relativeTimeLabel, riskLabel, strategyTypeLabel, translateAssetName, uiText } from "@/lib/i18n";
import { ex, percent, score } from "@/lib/market/currencyUnits";
import { summarizeStrategyFamilies } from "@/lib/strategies/familyComparison";
import type { ExchangeGraphAudit } from "@/lib/strategies/graph/graphTypes";
import {
  defaultScannerStrategyFilters,
  filterStrategiesForScanner,
  strategySourceIds,
  type StrategyFamilyFilter,
  type ScannerStrategyGraphCaps,
  type ScannerStrategyFilters,
  type StrategyFreshnessFilter,
} from "@/lib/strategies/strategyFilters";
import type { Strategy } from "@/lib/types";

function compactNumber(value: number): string {
  if (value >= 1000000) {
    return `${(value / 1000000).toFixed(1)}M`;
  }
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1)}K`;
  }
  return value.toFixed(value >= 10 ? 0 : 1);
}

function primaryAsset(strategy: Strategy): string {
  if (strategy.type === "recipe_3_to_1") {
    return strategy.steps.find((step) => step.action === "sell")?.assetName ?? strategy.steps[0]?.assetName ?? strategy.title;
  }
  return strategy.steps[0]?.assetName.replace(" source spread", "") ?? strategy.title.replace(" source spread", "");
}

function pathLabel(strategy: Strategy, locale: Locale): string {
  if (strategy.type === "recipe_3_to_1") {
    return locale === "zh-Hant" ? "3:1 重鑄" : "3:1 reforge";
  }
  if (strategy.type === "cross_currency_flip") {
    return locale === "zh-Hant" ? "來源價差" : "source spread";
  }
  const route = strategy.steps.map((step) => step.assetName).join(" / ");
  return route.length > 44 ? `${route.slice(0, 44)}...` : route;
}

function scannerSearchParams(
  locale: Locale,
  filters: ScannerStrategyFilters,
  graphCaps: ScannerStrategyGraphCaps,
  top?: number,
  pool?: number,
): URLSearchParams {
  const search = new URLSearchParams({
    minRoiPct: String(filters.minRoiPct),
    minLiquidityScore: String(filters.minLiquidityScore),
    minSpreadPersistencePct: String(filters.minSpreadPersistencePct),
    maxSourceDisagreementPct: String(filters.maxSourceDisagreementPct),
    risk: filters.risk,
    type: filters.type,
    family: filters.family,
    sourceId: filters.sourceId,
    freshness: filters.freshness,
  });
  if (filters.lagResilientOnly) {
    search.set("lagResilientOnly", "1");
  }
  if (graphCaps.graphMaxEdges !== undefined) {
    search.set("graphMaxEdges", String(graphCaps.graphMaxEdges));
  }
  if (graphCaps.graphMaxOutgoing !== undefined) {
    search.set("graphMaxOutgoing", String(graphCaps.graphMaxOutgoing));
  }
  if (top !== undefined) {
    search.set("top", String(top));
  }
  if (pool !== undefined) {
    search.set("pool", String(pool));
  }
  if (locale === "zh-Hant") {
    search.set("lang", "zh-Hant");
  }
  return search;
}

function scannerPreviewHref(
  strategyId: string,
  locale: Locale,
  filters: ScannerStrategyFilters,
  graphCaps: ScannerStrategyGraphCaps,
  top?: number,
  pool?: number,
): string {
  const search = new URLSearchParams({ detail: strategyId });
  scannerSearchParams(locale, filters, graphCaps, top, pool).forEach((value, key) => search.set(key, value));
  return `/scanner?${search.toString()}#strategy-detail-panel`;
}

function scannerExportHref(
  format: "csv" | "markdown",
  locale: Locale,
  filters: ScannerStrategyFilters,
  graphCaps: ScannerStrategyGraphCaps,
  top?: number,
  pool?: number,
): string {
  const search = scannerSearchParams(locale, filters, graphCaps, top, pool);
  search.set("format", format);
  return `/api/strategies?${search.toString()}`;
}

function strategyDetailHref(
  strategyId: string,
  locale: Locale,
  filters: ScannerStrategyFilters,
  graphCaps: ScannerStrategyGraphCaps,
  top?: number,
  pool?: number,
): string {
  return `/strategies/${strategyId}?${scannerSearchParams(locale, filters, graphCaps, top, pool).toString()}`;
}

function benchmarkBaselineLabel(baselines: Strategy["type"][], locale: Locale): string {
  return baselines.length
    ? baselines.map((type) => strategyTypeLabel(type, locale)).join(", ")
    : "n/a";
}

export function StrategyTable({
  strategies,
  locale,
  initialFilters = defaultScannerStrategyFilters,
  initialGraphCaps = {},
  initialTop,
  initialPool,
  graphAudit,
}: {
  strategies: Strategy[];
  locale: Locale;
  initialFilters?: ScannerStrategyFilters;
  initialGraphCaps?: ScannerStrategyGraphCaps;
  initialTop?: number;
  initialPool?: number;
  graphAudit?: ExchangeGraphAudit;
}) {
  const [filters, setFilters] = useState<ScannerStrategyFilters>(initialFilters);
  const t = uiText[locale];
  const sourceIds = useMemo(() => [...new Set(strategies.flatMap(strategySourceIds))].sort(), [strategies]);
  const filtered = useMemo(() => {
    return filterStrategiesForScanner(strategies, filters);
  }, [strategies, filters]);
  const familySummary = useMemo(() => summarizeStrategyFamilies(filtered), [filtered]);
  const setFilter = <Key extends keyof ScannerStrategyFilters>(key: Key, value: ScannerStrategyFilters[Key]) => {
    setFilters((current) => ({ ...current, [key]: value }));
  };

  return (
    <section className="panel strategyPanel">
      <div className="panelHeader">
        <div>
          <p className="eyebrow">{t.dryRunScanner}</p>
          <h2>{t.topManualCandidates}</h2>
          <p className="panelSubtle">{filtered.length} {t.candidatesSubtitle}</p>
        </div>
        <form action="/scanner" className="filterBar" method="get">
          {locale === "zh-Hant" ? <input type="hidden" name="lang" value="zh-Hant" /> : null}
          {initialTop !== undefined ? <input type="hidden" name="top" value={initialTop} /> : null}
          {initialPool !== undefined ? <input type="hidden" name="pool" value={initialPool} /> : null}
          <label>
            {t.minProfitLoss}
            <input
              type="number"
              name="minRoiPct"
              min="0"
              max="50"
              step="0.1"
              value={filters.minRoiPct}
              onChange={(event) => setFilter("minRoiPct", Number(event.target.value))}
            />
          </label>
          <label>
            {t.liquidity}
            <input
              type="number"
              name="minLiquidityScore"
              min="0"
              max="100"
              value={filters.minLiquidityScore}
              onChange={(event) => setFilter("minLiquidityScore", Number(event.target.value))}
            />
          </label>
          <label>
            {t.spreadPersistence}
            <input
              type="number"
              name="minSpreadPersistencePct"
              min="0"
              max="100"
              step="1"
              value={filters.minSpreadPersistencePct}
              onChange={(event) => setFilter("minSpreadPersistencePct", Number(event.target.value))}
            />
          </label>
          <label>
            {t.maxSourceDisagreement}
            <input
              type="number"
              name="maxSourceDisagreementPct"
              min="0"
              max="100"
              step="1"
              value={filters.maxSourceDisagreementPct}
              onChange={(event) => setFilter("maxSourceDisagreementPct", Number(event.target.value))}
            />
          </label>
          <label>
            {t.risk}
            <select name="risk" value={filters.risk} onChange={(event) => setFilter("risk", event.target.value as ScannerStrategyFilters["risk"])}>
              <option value="all">{t.all}</option>
              <option value="low">{t.low}</option>
              <option value="medium">{t.medium}</option>
              <option value="high">{t.high}</option>
            </select>
          </label>
          <label>
            {t.type}
            <select name="type" value={filters.type} onChange={(event) => setFilter("type", event.target.value as ScannerStrategyFilters["type"])}>
              <option value="all">{t.all}</option>
              <option value="recipe_3_to_1">{strategyTypeLabel("recipe_3_to_1", locale)}</option>
              <option value="cross_currency_flip">{strategyTypeLabel("cross_currency_flip", locale)}</option>
              <option value="triangular">{strategyTypeLabel("triangular", locale)}</option>
              <option value="quadrilateral">{strategyTypeLabel("quadrilateral", locale)}</option>
              <option value="multi_hop">{strategyTypeLabel("multi_hop", locale)}</option>
            </select>
          </label>
          <label>
            {t.family}
            <select name="family" value={filters.family} onChange={(event) => setFilter("family", event.target.value as StrategyFamilyFilter)}>
              <option value="all">{t.all}</option>
              <option value="baseline">{t.baseline}</option>
              <option value="experimental">{t.experimental}</option>
            </select>
          </label>
          <label>
            {t.source}
            <select name="sourceId" value={filters.sourceId} onChange={(event) => setFilter("sourceId", event.target.value)}>
              <option value="all">{t.all}</option>
              {sourceIds.map((sourceId) => <option key={sourceId} value={sourceId}>{sourceId}</option>)}
            </select>
          </label>
          <label>
            {t.freshness}
            <select name="freshness" value={filters.freshness} onChange={(event) => setFilter("freshness", event.target.value as StrategyFreshnessFilter)}>
              <option value="all">{t.all}</option>
              <option value="15m">15m</option>
              <option value="60m">60m</option>
              <option value="24h">24h</option>
              <option value="stale">stale</option>
            </select>
          </label>
          <label>
            Graph edges
            <input
              type="number"
              name="graphMaxEdges"
              min="1"
              max="1000"
              defaultValue={initialGraphCaps.graphMaxEdges ?? ""}
            />
          </label>
          <label>
            Graph outgoing
            <input
              type="number"
              name="graphMaxOutgoing"
              min="1"
              max="100"
              defaultValue={initialGraphCaps.graphMaxOutgoing ?? ""}
            />
          </label>
          <label>
            <input
              type="checkbox"
              name="lagResilientOnly"
              value="1"
              checked={Boolean(filters.lagResilientOnly)}
              onChange={(event) => setFilter("lagResilientOnly", event.target.checked ? true : undefined)}
            />
            {t.lagResilientOnly}
          </label>
          <button className="iconButton" type="submit"><SlidersHorizontal aria-hidden size={16} />{t.applyFilters}</button>
          <Link className="textLink" href={scannerExportHref("csv", locale, filters, initialGraphCaps, initialTop, initialPool)}>Export CSV</Link>
          <Link className="textLink" href={scannerExportHref("markdown", locale, filters, initialGraphCaps, initialTop, initialPool)}>Export Markdown</Link>
          <Link className="textLink" href={localeHref("/scanner", locale)}>{t.clearFilters}</Link>
        </form>
      </div>
      {graphAudit ? <RouteGraphAuditStrip audit={graphAudit} /> : null}
      {filtered.length ? (
        <div className="familyComparisonStrip" aria-label={t.family}>
          {familySummary.families.map((family) => (
            <span
              key={family.label}
              title={`${family.reason} ${family.sourceDisagreementProfile} ${family.liquidityProfile} ${family.fillRiskProfile}`}
            >
              <small>{uiText[locale][family.label]}</small>
              <strong>{family.candidateCount} / {percent(family.medianNetRoi)}</strong>
              <small>{t.fillProbability} {percent(family.averageFillProbability)} / {t.risk} {percent(family.highRiskShare)}</small>
              <small>Source {percent(family.averageSourceDisagreement)} / {t.spreadPersistence} {percent(family.averageSpreadPersistence)}</small>
              <small><b>{family.recommendation}</b> / benchmark {benchmarkBaselineLabel(family.benchmarkBaselines, locale)}</small>
              <small>FP proxy {percent(family.falsePositiveProxy)} / floor {ex(family.volumeMinMedianEx)} / size {ex(family.maxRecommendedSizeMedianEx)}</small>
            </span>
          ))}
        </div>
      ) : null}
      <div className="tableWrap">
        <table>
          <thead>
            <tr>
              <th>{t.item}</th>
              <th>{t.path}</th>
              <th>{t.profitLoss}</th>
              <th>{t.net}</th>
              <th>{t.suggestedSize}</th>
              <th>{t.goldCost}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((strategy) => {
              const asset = primaryAsset(strategy);
              const translated = translateAssetName(asset);
              return (
                <tr key={strategy.id}>
                  <td>
                    <div className="itemCell">
                      <StrategyGlyph type={strategy.type} />
                      <span>
                        <Link href={strategyDetailHref(strategy.id, locale, filters, initialGraphCaps, initialTop, initialPool)}>{asset}</Link>
                        {locale === "zh-Hant" && translated ? <small>{translated}</small> : null}
                      </span>
                    </div>
                  </td>
                  <td>
                    <span className="routeText">{pathLabel(strategy, locale)}</span>
                    <small>{strategyTypeLabel(strategy.type, locale)} / {uiText[locale][strategy.familyLabel]} / {strategySourceIds(strategy).join(", ")}</small>
                  </td>
                  <td className={strategy.netRoi >= 0 ? "profitCell" : "lossCell"}>
                    {percent(strategy.netRoi)}
                    <small>{t.expectedNextHour} {percent(strategy.expectedNetRoiNext1h)} / {riskLabel(strategy.riskLevel, locale)}</small>
                    {strategy.lagResilience ? (
                      <small title={strategy.lagResilience.liveBreakEven.summary}>
                        {strategy.lagResilience.executionMode === "maker_preferred"
                          ? t.makerReadyBadge
                          : strategy.lagResilience.executionMode === "hybrid_limit"
                            ? t.hybridLimitBadge
                            : t.verifyOnlyBadge}
                        {" · "}
                        {t.lagAdjustedRoi} {percent(strategy.lagResilience.lagAdjustedNetRoi)}
                      </small>
                    ) : null}
                    <small>{relativeTimeLabel(strategy.generatedAt, locale)}</small>
                  </td>
                  <td>{ex(strategy.netProfitEx)}</td>
                  <td>
                    {ex(strategy.maxRecommendedSizeEx)}
                    <small>{t.liquidity} {score(strategy.liquidityScore)} / {t.spreadPersistence} {percent(strategy.spreadPersistence)}</small>
                    <small>{t.fillProbability} {percent(strategy.fillProbabilityEstimate)} / {t.prediction} {score(strategy.predictionScore)}</small>
                    <small>Source {percent(strategy.sourceDisagreement)}</small>
                  </td>
                  <td>
                    {compactNumber(strategy.wear.goldCost)}
                    <small>{ex(strategy.wear.totalWearEx)}</small>
                  </td>
                  <td className="iconActions">
                    <Link href={scannerPreviewHref(strategy.id, locale, filters, initialGraphCaps, initialTop, initialPool)} title="Preview in scanner" aria-label="Preview in scanner">
                      <Eye aria-hidden size={16} />
                    </Link>
                    <Link href={strategyDetailHref(strategy.id, locale, filters, initialGraphCaps, initialTop, initialPool)} title={t.openDetail} aria-label={t.openDetail}>
                      <ExternalLink aria-hidden size={16} />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {filtered.length === 0 ? <p className="muted">{t.noCandidates}</p> : null}
    </section>
  );
}
