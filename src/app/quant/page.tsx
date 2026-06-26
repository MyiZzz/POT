import Link from "next/link";
import { Activity, BarChart3, Gauge, TrendingUp } from "lucide-react";
import { AppChrome } from "@/components/AppChrome";
import { PriceChart } from "@/components/PriceChart";
import { runQuantSignalBacktest } from "@/lib/quant/backtest";
import { buildQuantSignalReport, QUANT_SIGNAL_FAMILIES, QUANT_SIGNAL_LABELS } from "@/lib/quant/signals";
import {
  DEFAULT_QUANT_PAGE_BACKTEST_HORIZON_HOURS,
  DEFAULT_QUANT_PAGE_BACKTEST_MAX_WINDOWS,
  DEFAULT_QUANT_PAGE_BACKTEST_TOP,
  filterQuantSignalReport,
  MAX_QUANT_VIEW_SOURCE_SIGNALS,
  QUANT_SIGNAL_FILTER_PRESETS,
  parseQuantSignalFilters,
  quantSignalCategoryCounts,
  quantSignalDrilldownGroups,
  quantSignalFilterSummary,
  quantSignalLabelParam,
  type QuantSignalFilterPresetId,
  type QuantSignalFilterState,
} from "@/lib/quant/view";
import { loadMarketState } from "@/lib/storage";
import { assetNameLabel, localeHref, resolveLocale } from "@/lib/i18n";
import { percent, score } from "@/lib/market/currencyUnits";

function quantFilterHref(
  locale: "en" | "zh-Hant",
  current: QuantSignalFilterState,
  patch: Partial<{
    category: QuantSignalFilterState["category"] | null;
    family: QuantSignalFilterState["family"] | null;
    label: QuantSignalFilterState["label"] | null;
  }>,
): string {
  const patchValue = <K extends "category" | "family" | "label">(key: K): QuantSignalFilterState[K] => (
    Object.prototype.hasOwnProperty.call(patch, key)
      ? (patch[key] ?? undefined) as QuantSignalFilterState[K]
      : current[key]
  );
  const next: Pick<QuantSignalFilterState, "category" | "family" | "label"> = {
    category: patchValue("category"),
    family: patchValue("family"),
    label: patchValue("label"),
  };
  const params = new URLSearchParams();
  if (locale === "zh-Hant") {
    params.set("lang", locale);
  }
  if (next.category) {
    params.set("category", next.category);
  }
  if (next.family) {
    params.set("family", next.family);
  }
  if (next.label) {
    params.set("label", quantSignalLabelParam(next.label));
  }
  const query = params.toString();
  return query ? `/quant?${query}` : "/quant";
}

function quantPresetHref(
  locale: "en" | "zh-Hant",
  current: QuantSignalFilterState,
  preset: QuantSignalFilterPresetId,
): string {
  const params = new URLSearchParams();
  if (locale === "zh-Hant") {
    params.set("lang", locale);
  }
  params.set("preset", preset);
  if (current.category) {
    params.set("category", current.category);
  }
  return `/quant?${params.toString()}`;
}

function quantStateHref(
  locale: "en" | "zh-Hant",
  current: QuantSignalFilterState,
  path: string,
  extra: Record<string, string> = {},
): string {
  const params = new URLSearchParams();
  if (locale === "zh-Hant") {
    params.set("lang", locale);
  }
  if (current.category) {
    params.set("category", current.category);
  }
  if (current.preset) {
    params.set("preset", current.preset);
  }
  if (current.family) {
    params.set("family", current.family);
  }
  if (current.label) {
    params.set("label", quantSignalLabelParam(current.label));
  }
  params.set("top", String(current.top));
  for (const [key, value] of Object.entries(extra)) {
    params.set(key, value);
  }
  return `${path}?${params.toString()}`;
}

export default async function QuantPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const locale = resolveLocale(params);
  const filters = parseQuantSignalFilters(params);
  const state = await loadMarketState(true);
  const sourceReport = buildQuantSignalReport(state, { top: MAX_QUANT_VIEW_SOURCE_SIGNALS });
  const report = filterQuantSignalReport(sourceReport, filters);
  const optionFilterTop = { ...filters, top: MAX_QUANT_VIEW_SOURCE_SIGNALS };
  const labelOptionReport = filterQuantSignalReport(sourceReport, { ...optionFilterTop, label: undefined });
  const familyOptionReport = filterQuantSignalReport(sourceReport, { ...optionFilterTop, family: undefined });
  const categoryOptionReport = filterQuantSignalReport(sourceReport, { ...optionFilterTop, category: undefined });
  const backtest = runQuantSignalBacktest({
    state,
    top: DEFAULT_QUANT_PAGE_BACKTEST_TOP,
    horizonHours: DEFAULT_QUANT_PAGE_BACKTEST_HORIZON_HOURS,
    maxWindows: DEFAULT_QUANT_PAGE_BACKTEST_MAX_WINDOWS,
    category: filters.category,
    family: filters.family,
    label: filters.label,
  });
  const accumulateCount = report.byLabel["Accumulate Candidate"];
  const avoidCount = report.byLabel["Avoid / Distribution Risk"];
  const activeFamilyCount = Object.values(report.byFamily).filter((count) => count > 0).length;
  const categoryCounts = quantSignalCategoryCounts(categoryOptionReport.signals).slice(0, 12);
  const hasFilters = Boolean(filters.category || filters.family || filters.label);
  const filterSummary = quantSignalFilterSummary(filters);
  const visibleSignals = report.signals.slice(0, 80);
  const drilldownGroups = quantSignalDrilldownGroups(report.signals, 4);
  const activePresetId = QUANT_SIGNAL_FILTER_PRESETS.find((preset) => (
    filters.family === preset.family && filters.label === preset.label
  ))?.id;
  const presetCounts = new Map(QUANT_SIGNAL_FILTER_PRESETS.map((preset) => [
    preset.id,
    filterQuantSignalReport(sourceReport, {
      ...optionFilterTop,
      category: filters.category,
      family: preset.family,
      label: preset.label,
    }).signals.length,
  ]));

  return (
    <AppChrome locale={locale} active="quant" league={state.league} updatedAt={report.generatedAt}>
      <header className="workspaceHeader">
        <div>
          <p className="eyebrow">Quant signals</p>
          <h1>Quant</h1>
          <p className="panelSubtle">{filterSummary}</p>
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
          <span><strong>{activeFamilyCount}</strong><small>active families</small></span>
        </div>
        <div className="metric">
          <Activity aria-hidden />
          <span><strong>{state.league}</strong><small>league</small></span>
        </div>
      </section>

      <section className="panel quantFilterPanel">
        <div className="panelHeader">
          <div>
            <p className="eyebrow">Research filters</p>
            <h2>{filterSummary}</h2>
          </div>
          <div className="panelActions">
            <Link className="textLink" href={quantStateHref(locale, filters, "/api/quant", { format: "csv" })}>Signals CSV</Link>
            <Link className="textLink" href={quantStateHref(locale, filters, "/api/quant", { format: "markdown" })}>Signals Markdown</Link>
            <Link
              className="textLink"
              href={quantStateHref(locale, filters, "/api/quant/backtest", {
                format: "csv",
                top: String(DEFAULT_QUANT_PAGE_BACKTEST_TOP),
                horizonHours: String(DEFAULT_QUANT_PAGE_BACKTEST_HORIZON_HOURS),
                maxWindows: String(DEFAULT_QUANT_PAGE_BACKTEST_MAX_WINDOWS),
              })}
            >
              Backtest CSV
            </Link>
            <Link
              className="textLink"
              href={quantStateHref(locale, filters, "/api/quant/backtest", {
                format: "markdown",
                top: String(DEFAULT_QUANT_PAGE_BACKTEST_TOP),
                horizonHours: String(DEFAULT_QUANT_PAGE_BACKTEST_HORIZON_HOURS),
                maxWindows: String(DEFAULT_QUANT_PAGE_BACKTEST_MAX_WINDOWS),
              })}
            >
              Backtest Markdown
            </Link>
            <Link
              className="textLink"
              href={quantStateHref(locale, filters, "/backtest", {
                top: String(DEFAULT_QUANT_PAGE_BACKTEST_TOP),
                horizonHours: String(DEFAULT_QUANT_PAGE_BACKTEST_HORIZON_HOURS),
                maxWindows: String(DEFAULT_QUANT_PAGE_BACKTEST_MAX_WINDOWS),
              })}
            >
              Open backtest
            </Link>
            {hasFilters ? <Link className="textLink" href={localeHref("/quant", locale)}>Clear</Link> : null}
          </div>
        </div>
        <div className="categoryStrip quantFilterStrip">
          {QUANT_SIGNAL_FILTER_PRESETS.map((preset) => (
            <Link
              className={activePresetId === preset.id ? "active" : undefined}
              href={localeHref(quantPresetHref(locale, filters, preset.id), locale)}
              key={preset.id}
            >
              {preset.title} <small>{presetCounts.get(preset.id) ?? 0}</small>
            </Link>
          ))}
        </div>
        <div className="categoryStrip quantFilterStrip">
          <Link className={!filters.label ? "active" : undefined} href={localeHref(quantFilterHref(locale, filters, { label: null }), locale)}>
            All labels <small>{labelOptionReport.signals.length}</small>
          </Link>
          {QUANT_SIGNAL_LABELS.map((label) => (
            <Link
              className={filters.label === label ? "active" : undefined}
              href={localeHref(quantFilterHref(locale, filters, { label }), locale)}
              key={label}
            >
              {label} <small>{labelOptionReport.byLabel[label]}</small>
            </Link>
          ))}
        </div>
        <div className="categoryStrip quantFilterStrip">
          <Link className={!filters.family ? "active" : undefined} href={localeHref(quantFilterHref(locale, filters, { family: null }), locale)}>
            All families <small>{familyOptionReport.signals.length}</small>
          </Link>
          {QUANT_SIGNAL_FAMILIES.map((family) => (
            <Link
              className={filters.family === family ? "active" : undefined}
              href={localeHref(quantFilterHref(locale, filters, { family }), locale)}
              key={family}
            >
              {family} <small>{familyOptionReport.byFamily[family]}</small>
            </Link>
          ))}
        </div>
        <div className="categoryStrip quantFilterStrip">
          <Link className={!filters.category ? "active" : undefined} href={localeHref(quantFilterHref(locale, filters, { category: null }), locale)}>
            All categories <small>{categoryOptionReport.signals.length}</small>
          </Link>
          {categoryCounts.map(([category, count]) => (
            <Link
              className={filters.category === category ? "active" : undefined}
              href={localeHref(quantFilterHref(locale, filters, { category }), locale)}
              key={category}
            >
              {category} <small>{count}</small>
            </Link>
          ))}
        </div>
      </section>

      {drilldownGroups.length > 0 ? (
        <section className="twoColumn">
          {drilldownGroups.map((group) => (
            <article className="panel" key={group.family}>
              <div className="panelHeader">
                <div>
                  <p className="eyebrow">{group.family}</p>
                  <h2>{group.title}</h2>
                </div>
                <Link className="textLink" href={localeHref(quantFilterHref(locale, filters, { family: group.family }), locale)}>
                  Filter
                </Link>
              </div>
              <div className="tableWrap compactTable">
                <table>
                  <thead>
                    <tr><th>Asset</th><th>Label</th><th>Score</th><th>Metrics</th></tr>
                  </thead>
                  <tbody>
                    {group.rows.map(({ signal, metrics }) => (
                      <tr key={signal.id}>
                        <td>
                          <Link href={localeHref(`/market/${encodeURIComponent(signal.assetKey)}`, locale)}>
                            {assetNameLabel(signal.assetName, locale)}
                          </Link>
                          <small>{signal.category}</small>
                        </td>
                        <td>{signal.label}</td>
                        <td>{score(signal.score)}</td>
                        <td>
                          {metrics.map((metric) => (
                            <small key={metric.label}>{metric.label}: {metric.value}</small>
                          ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          ))}
        </section>
      ) : null}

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

      <section className="twoColumn">
        <article className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Signal replay</p>
              <h2>Historical behavior</h2>
              <p className="panelSubtle">T+{backtest.horizonHours}h, {backtest.windowCount} windows, {backtest.signalsEvaluated} evaluated signals</p>
            </div>
          </div>
          <div className="kpiGrid wide">
            <div><small>win rate</small><strong>{percent(backtest.winRate)}</strong></div>
            <div><small>avg return</small><strong>{percent(backtest.averageReturn)}</strong></div>
            <div><small>median return</small><strong>{percent(backtest.medianReturn)}</strong></div>
            <div><small>drawdown</small><strong>{percent(backtest.maxDrawdown)}</strong></div>
            <div><small>turnover</small><strong>{percent(backtest.turnover)}</strong></div>
            <div><small>false positives</small><strong>{percent(backtest.falsePositiveRateProxy)}</strong></div>
          </div>
          <PriceChart data={backtest.equityCurve.map((point) => ({ time: point.time, equityEx: point.equity }))} label="quant signal replay equity" />
          <p className="muted">{backtest.notes.join(" ")}</p>
        </article>

        <article className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Backtest families</p>
              <h2>T+1 family outcomes</h2>
            </div>
          </div>
          <div className="tableWrap compactTable">
            <table>
              <thead>
                <tr><th>Family</th><th>Count</th><th>Win</th><th>Avg</th></tr>
              </thead>
              <tbody>
                {Object.entries(backtest.byFamily).map(([family, stats]) => (
                  <tr key={family}>
                    <td>{family}</td>
                    <td>{stats.count}</td>
                    <td>{percent(stats.winRate)}</td>
                    <td>{percent(stats.averageReturn)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Backtest labels</p>
              <h2>Bucket outcomes</h2>
            </div>
          </div>
          <div className="tableWrap compactTable">
            <table>
              <thead>
                <tr><th>Label</th><th>Count</th><th>Win</th><th>Median</th><th>False+</th></tr>
              </thead>
              <tbody>
                {Object.entries(backtest.byLabel).map(([label, stats]) => (
                  <tr key={label}>
                    <td>{label}</td>
                    <td>{stats.count}</td>
                    <td>{percent(stats.winRate)}</td>
                    <td>{percent(stats.medianReturn)}</td>
                    <td>{percent(stats.falsePositiveRateProxy)}</td>
                  </tr>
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
            <h2>{filterSummary}</h2>
          </div>
          {hasFilters ? <Link className="textLink" href={localeHref("/quant", locale)}>Clear</Link> : null}
        </div>
        <div className="tableWrap marketTable">
          <table>
            <thead>
              <tr><th>Asset</th><th>Family</th><th>Label</th><th>Score</th><th>Confidence</th><th>Reason</th></tr>
            </thead>
            <tbody>
              {visibleSignals.length === 0 ? (
                <tr><td colSpan={6}>No quant signals match this filter set.</td></tr>
              ) : visibleSignals.map((signal) => (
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
                  <td>
                    {signal.reasons.map((reason) => <small key={reason}>{reason}</small>)}
                  </td>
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
